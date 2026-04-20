import { create } from 'zustand'
import { bridge } from '../bridge/electron'
import { useWorkspaceStore } from './workspaceStore'
import { PROJECT_TEMPLATES } from '../data/projectTemplates'

export type ScaffolderBackend = 'local' | 'opencode' | 'openclaude' | 'cloud'

export type CreatorStep = 'describe' | 'backend' | 'configure'
export type DescribeMode = 'template' | 'freeform'

/**
 * When startScaffold() succeeds, it publishes this record to the store.
 * ChatWindow listens for it via useEffect, then — once the new workspace has
 * fully swapped in — dispatches the scaffold prompt through the normal chat
 * flow (sendMessage). This indirection avoids calling hooks from outside a
 * component.
 */
export interface PendingDispatch {
  workspacePath: string                 // path we just created
  prompt:        string                 // full scaffold instructions
  backend:       ScaffolderBackend
  projectName:   string
  localModel?:   string
  cloudModel?:   string
}

interface State {
  open: boolean
  step: CreatorStep

  // Step 1 — describe
  mode:             DescribeMode
  selectedTemplate: string | null
  selectedFeatures: string[]
  freeText:         string

  // Step 2 — backend
  backend:     ScaffolderBackend | null
  localModel:  string
  cloudModel:  string

  // Step 3 — configure
  projectName: string
  nameError:   string

  // Progress
  status:      'idle' | 'creating-folder' | 'submitting' | 'failed'
  error:       string | null

  // Handoff to the chat flow
  pendingDispatch: PendingDispatch | null

  // Actions
  openWizard:       () => void
  closeWizard:      () => void
  reset:            () => void

  setStep:          (s: CreatorStep) => void
  setMode:          (m: DescribeMode) => void
  selectTemplate:   (id: string) => void
  toggleFeature:    (id: string) => void
  setFreeText:      (t: string) => void

  chooseBackend:    (b: ScaffolderBackend) => void
  setLocalModel:    (m: string) => void
  setCloudModel:    (m: string) => void

  setProjectName:   (n: string) => void

  /** 1) validate, 2) create workspace, 3) open it, 4) queue pending dispatch. */
  startScaffold:    () => Promise<void>
  /** ChatWindow calls this after consuming pendingDispatch. */
  clearPending:     () => void
}

const NAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_-]*$/

const DEFAULT_STATE: Pick<State, 'open' | 'step' | 'mode' | 'selectedTemplate' | 'selectedFeatures' | 'freeText' | 'backend' | 'localModel' | 'cloudModel' | 'projectName' | 'nameError' | 'status' | 'error' | 'pendingDispatch'> = {
  open:             false,
  step:             'describe',
  mode:             'template',
  selectedTemplate: null,
  selectedFeatures: [],
  freeText:         '',
  backend:          null,
  localModel:       '',
  cloudModel:       '',
  projectName:      '',
  nameError:        '',
  status:           'idle',
  error:            null,
  pendingDispatch:  null,
}

export const useProjectCreatorStore = create<State>((set, get) => ({
  ...DEFAULT_STATE,

  openWizard:  () => set({ ...DEFAULT_STATE, open: true }),
  closeWizard: () => set({ open: false }),
  reset:       () => set({ ...DEFAULT_STATE }),

  setStep:        (s) => set({ step: s }),
  setMode:        (m) => set({ mode: m }),
  selectTemplate: (id) => set({ selectedTemplate: id, selectedFeatures: [] }),
  toggleFeature:  (id) => set((s) => ({
    selectedFeatures: s.selectedFeatures.includes(id)
      ? s.selectedFeatures.filter((f) => f !== id)
      : [...s.selectedFeatures, id],
  })),
  setFreeText:    (t) => set({ freeText: t }),

  chooseBackend:  (b) => set({ backend: b }),
  setLocalModel:  (m) => set({ localModel: m }),
  setCloudModel:  (m) => set({ cloudModel: m }),

  setProjectName: (n) => {
    if (!n.trim()) set({ projectName: n, nameError: 'Project name is required' })
    else if (!NAME_REGEX.test(n)) set({ projectName: n, nameError: 'Letters, digits, hyphen, underscore only. Must start with a letter.' })
    else set({ projectName: n, nameError: '' })
  },

  startScaffold: async () => {
    const s = get()
    if (!s.backend) { set({ status: 'failed', error: 'No backend selected' }); return }
    if (!s.projectName || s.nameError) { set({ status: 'failed', error: s.nameError || 'Invalid project name' }); return }

    // Build the scaffold prompt
    const prompt = buildScaffoldPrompt(s)
    if (!prompt) { set({ status: 'failed', error: 'Nothing to scaffold — pick a template or enter a description.' }); return }

    set({ status: 'creating-folder', error: null })
    try {
      const ws = await bridge.workspace.create(s.projectName)
      if (!ws) {
        // User cancelled the native folder picker
        set({ status: 'idle' })
        return
      }

      // Switch the active workspace so ChatWindow re-renders pointed at the
      // new folder. openPath(ws.path) seeds useWorkspaceStore.workspace.
      await useWorkspaceStore.getState().openPath(ws.path)

      set({
        status:          'submitting',
        pendingDispatch: {
          workspacePath: ws.path,
          prompt,
          backend:       s.backend,
          projectName:   s.projectName,
          localModel:    s.localModel || undefined,
          cloudModel:    s.cloudModel || undefined,
        },
      })
    } catch (e) {
      set({ status: 'failed', error: e instanceof Error ? e.message : String(e) })
    }
  },

  clearPending: () => set({ pendingDispatch: null, open: false, status: 'idle' }),
}))

// ── Prompt composition ───────────────────────────────────────────────────────

function buildScaffoldPrompt(s: State): string | null {
  if (s.mode === 'template') {
    const tpl = PROJECT_TEMPLATES.find((t) => t.id === s.selectedTemplate)
    if (!tpl) return null
    // Reuse the template's own scaffold prompt generator — it already knows
    // how to produce complete, production-ready instructions for every stack.
    return tpl.scaffoldPrompt(s.projectName, s.selectedFeatures)
  }
  // Free-form
  const text = s.freeText.trim()
  if (!text) return null
  return [
    `You are scaffolding a new project called "${s.projectName}" from this free-text description:`,
    '',
    text,
    '',
    'Create all necessary files using the file-writing tools. Install dependencies with the standard package manager for the chosen stack. Verify the starter boots by running its build or test command. Fix any errors you hit and re-run until the starter passes. Finish with a one-line summary of what you built.',
  ].join('\n')
}
