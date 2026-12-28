// @description 密码哈希：scrypt（格式 salt:hash）。独立于 h3，scripts/migrate.ts 可直接引用
// @see ./auth.ts 转发本文件的函数
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

/**
 * @description 生成密码哈希
 * @param password 明文
 * @returns salt:hash
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`
}

/**
 * @description 校验明文与存储哈希是否匹配
 * @param password 用户输入的明文
 * @param stored 库中 salt:hash
 */
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const candidate = scryptSync(password, salt, 64)
  const expected = Buffer.from(hash, 'hex')
  if (candidate.length !== expected.length) return false
  return timingSafeEqual(candidate, expected)
}
