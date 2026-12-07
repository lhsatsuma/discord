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

import type {ButtonInteraction} from 'discord.js';

type ButtonHandler = (interaction: ButtonInteraction) => Promise<void>;

const handlers = new Map<string, ButtonHandler>();
const queues = new Map<string, Promise<void>>();

export function registerButtonSession(key: string, handler: ButtonHandler): () => void
{
    handlers.set(key, handler);
    return () => {
        if (handlers.get(key) === handler) handlers.delete(key);
    };
}

export async function dispatchButtonSession(key: string, interaction: ButtonInteraction): Promise<boolean>
{
    const handler = handlers.get(key);
    if (!handler) return false;

    const previous = queues.get(key) ?? Promise.resolve();
    const current = previous.then(() => handler(interaction));
    const queued = current.catch(() => undefined);
    queues.set(key, queued);
    try {
        await current;
        return true;
    } finally {
        if (queues.get(key) === queued) queues.delete(key);
    }
}
