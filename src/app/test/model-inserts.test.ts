/*
 * Copyright (c) 2025 Luis Satsuma
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import type {QueryResult} from 'pg'

process.env.DISCORD_BOT_TOKEN = 'test-token'
process.env.DISCORD_BOT_ID = '12345678901234567'
process.env.DISCORD_BOT_ADMIN_CHANNEL = '12345678901234567'
process.env.DB_HOST = '127.0.0.1'
process.env.DB_USER = 'test'
process.env.DB_PASSWORD = 'test'
process.env.DB_NAME = 'test'
process.env.DB_PORT = '5432'
process.env.TZ = 'UTC'
;(globalThis as typeof globalThis & {entryMode: string}).entryMode = 'test'

const [{default: database}, {default: memes}, {default: pickupLines}] = await Promise.all([
  import('../src/includes/database/database_pg.ts'),
  import('../src/models/memes.ts'),
  import('../src/models/pickup_lines.ts'),
])

const originalQuery = database.query.bind(database)
const insertedIds = new Set<string>()
let nextOrder = 1

test.after(() => {
  database.query = originalQuery
})

test('singleton meme and pickup line models create unique IDs on consecutive saves', async () => {
  database.query = async (sql: string, params?: unknown[]) => {
    if (sql.includes('MAX(COALESCE(order_id, 0))+1')) {
      return {rows: [{order_max: nextOrder++}], rowCount: 1} as QueryResult
    }
    if (sql.startsWith('INSERT INTO')) {
      const insert = /INSERT INTO (\w+) \(([^)]+)\)/.exec(sql)
      const table = insert?.[1]
      const idIndex = insert?.[2].split(', ').indexOf('id') ?? -1
      const id = String(params?.[idIndex])
      const key = `${table}:${id}`
      if (insertedIds.has(key)) throw new Error(`duplicate primary key ${key}`)
      insertedIds.add(key)
      return {rows: [], rowCount: 1} as QueryResult
    }
    throw new Error(`Unexpected SQL in model insert test: ${sql}`)
  }

  const memeOne = await memes.save({server: 'guild-1', description: 'one', content: 'https://example.com/one.png'}, {forceInsert: true})
  const memeTwo = await memes.save({server: 'guild-1', description: 'two', content: 'https://example.com/two.png'}, {forceInsert: true})
  const pickupOne = await pickupLines.save({server: 'guild-1', locale: 'en-US', content: 'one'}, {forceInsert: true})
  const pickupTwo = await pickupLines.save({server: 'guild-1', locale: 'en-US', content: 'two'}, {forceInsert: true})

  assert.ok(memeOne)
  assert.ok(memeTwo)
  assert.notEqual(memeOne.id, memeTwo.id)
  assert.notEqual(memeOne.order_id, memeTwo.order_id)
  assert.ok(pickupOne)
  assert.ok(pickupTwo)
  assert.notEqual(pickupOne.id, pickupTwo.id)
})
