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

import type {Message, MessageEditOptions} from 'discord.js';
import log from '#includes/log.ts';

export async function safeEditMessage(message: Message, options: MessageEditOptions, context: string): Promise<boolean>
{
	try {
		await message.edit(options);
		return true;
	} catch (error) {
		if (typeof error === 'object' && error !== null && 'code' in error && error.code === 10008) {
			log.debug(`${context}: Discord message ${message.id} was deleted before it could be updated.`);
			return false;
		}
		throw error;
	}
}

declare const bot_cfg: {ADMIN_CHANNEL_ID: string};
declare const getUtils: () => {getColor(color: string): any};

class utils
{
	randomInt (min: number, max: number) { // min and max included
		return Math.floor(Math.random() * (max - min + 1) + min);
	}

	reacts = async (message: any, reacts: any[]) => {
		return new Promise((resolve) => {
			reacts.forEach((emoji, idx) => {
				message.react(emoji).then(() => {
					if(idx === reacts.length-1){
						resolve(true);
					}
				});
			});
		});
	}
	validateDate = (date: string) => {
		if(date.length !== 10){
			return false;
		}
		let date_regex = /^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[1-2][0-9]|3[0-1])$/;
		return date_regex.test(date);
	}

	channelSuperAdmin = async (compare: string) => {
		return bot_cfg.ADMIN_CHANNEL_ID === compare;
	}

	memoryUsage()
	{
		return {
			total: (process.memoryUsage().rss / 1024 / 1024).toFixed(2)+'MB',
			used: ((process.memoryUsage().heapUsed + process.memoryUsage().arrayBuffers + process.memoryUsage().external) / 1024 / 1024).toFixed(2)+'MB',
		}
	}

	sleep = (ms: number) => {
		return new Promise((resolve) => {
			setTimeout(resolve, ms);
		});
	}
}

const instance = new utils();
export default instance;
