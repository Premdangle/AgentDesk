import crypto from 'node:crypto'
import machineIdPkg from 'node-machine-id'
const { machineIdSync } = machineIdPkg
import { getWorkspaceConfig, saveWorkspaceConfig } from './workspace.service'

function deriveKey(cryptoSalt: Buffer): Buffer {
  const machineId = machineIdSync()
  return crypto.scryptSync(machineId + cryptoSalt.toString('hex'), cryptoSalt, 32) as Buffer
}

export function encryptValue(plaintext: string, cryptoSalt: Buffer): { encryptedKey: string; iv: string } {
  const key = deriveKey(cryptoSalt)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return {
    encryptedKey: Buffer.concat([encrypted, authTag]).toString('base64'),
    iv: iv.toString('base64'),
  }
}

export function decryptValue(encryptedKey: string, iv: string, cryptoSalt: Buffer): string {
  const key = deriveKey(cryptoSalt)
  const encBuf = Buffer.from(encryptedKey, 'base64')
  const authTag = encBuf.subarray(encBuf.length - 16)
  const ciphertext = encBuf.subarray(0, encBuf.length - 16)
  const ivBuf = Buffer.from(iv, 'base64')
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, ivBuf)
  decipher.setAuthTag(authTag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}

export function setApiKey(workspacePath: string, providerId: string, plainKey: string): void {
  const config = getWorkspaceConfig(workspacePath)
  const salt = Buffer.from(config.cryptoSalt, 'base64')
  const { encryptedKey, iv } = encryptValue(plainKey, salt)
  config.apiKeys[providerId] = { encryptedKey, iv, addedAt: Date.now() }
  saveWorkspaceConfig(workspacePath, config)
}

export function getApiKey(workspacePath: string, providerId: string): string | null {
  const config = getWorkspaceConfig(workspacePath)
  const stored = config.apiKeys[providerId]
  if (!stored) return null
  try {
    const salt = Buffer.from(config.cryptoSalt, 'base64')
    return decryptValue(stored.encryptedKey, stored.iv, salt)
  } catch {
    return null
  }
}

export function removeApiKey(workspacePath: string, providerId: string): void {
  const config = getWorkspaceConfig(workspacePath)
  delete config.apiKeys[providerId]
  saveWorkspaceConfig(workspacePath, config)
}

export function setSetting(workspacePath: string, key: string, value: unknown): void {
  const config = getWorkspaceConfig(workspacePath)
  ;(config.settings as Record<string, unknown>)[key] = value
  saveWorkspaceConfig(workspacePath, config)
}
