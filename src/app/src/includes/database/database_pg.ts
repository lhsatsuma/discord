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

import { Pool, type PoolClient } from 'pg';
import log from '#includes/log.ts';
import config from '#includes/config.ts';

class database_pg
{
	host: string;
	host_user: string;
	host_pwd: string;
	db_name: string;
	db_port: number;
	pool?: Pool;
	private transactionClients = new Map<symbol, PoolClient>();

	constructor()
	{
		this.host = config.DB_HOST;
		this.host_user = config.DB_USER;
		this.host_pwd = config.DB_PASSWORD;
		this.db_name = config.DB_NAME;
		this.db_port = config.DB_PORT;
	}
	createPool()
	{
		if(this.pool){
			return this.pool;
		}

		const pool = new Pool({
			host: this.host,
			user: this.host_user,
			password: this.host_pwd,
			database: this.db_name,
			port: this.db_port ? Number(this.db_port) : undefined,
			connectionTimeoutMillis: 5000,
			idleTimeoutMillis: 15000,
		});
		pool.on('error', (err) => {
			log.err('[DataBase] Error: '+err);
		});
		this.pool = pool;
		return pool;
	}

	async testConnection(): Promise <any>
	{
		try{
			(await this.createPool().connect()).release();
			return {status: true};
		}catch(e){
			return {status: false, err: e};
		}
	}

	async query(text: string, params?: any[], transactionId?: symbol)
	{
		if(config.LOG_QUERY){
			log.debug('[SQL][QUERY] '+text);
			if(params){
				log.debug('[SQL][PARAM] '+JSON.stringify(params));
			}
		}
		const startedAt = performance.now();
		const transactionClient = transactionId ? this.transactionClients.get(transactionId) : undefined;
		if (transactionId && !transactionClient) {
			throw new Error('Database transaction is no longer active.');
		}
		const res = transactionClient
			? await transactionClient.query(text, params)
			: await this.createPool().query(text, params);
		const durationMs = performance.now() - startedAt;
		if (durationMs >= 1000) {
			const querySummary = text.replace(/\s+/g, ' ').trim().slice(0, 240);
			log.warning(`[SQL] Slow query (${durationMs.toFixed(0)}ms, ${res.rowCount ?? 0} rows): ${querySummary}`);
		}

		if(config.LOG_QUERY){
			log.debug('[SQL][RESULTS] rowCount: '+(res.rowCount ?? 0)+ ` | Duration: ${durationMs.toFixed(0)}ms`);
		}
		return res;
	}

	async beginTransaction(): Promise<symbol>
	{
		const client = await this.createPool().connect();
		const transactionId = Symbol('database transaction');
		this.transactionClients.set(transactionId, client);
		try {
			await this.query('BEGIN', [], transactionId);
			return transactionId;
		} catch (error) {
			this.transactionClients.delete(transactionId);
			client.release();
			throw error;
		}
	}

	async rollBack(transactionId: symbol): Promise<boolean>
	{
		const client = this.transactionClients.get(transactionId);
		if (!client) return false;
		try {
			await this.query('ROLLBACK', [], transactionId);
			return true;
		} finally {
			this.transactionClients.delete(transactionId);
			client.release();
		}
	}

	async commit(transactionId: symbol): Promise<boolean>
	{
		const client = this.transactionClients.get(transactionId);
		if (!client) return false;
		try {
			await this.query('COMMIT', [], transactionId);
			return true;
		} finally {
			this.transactionClients.delete(transactionId);
			client.release();
		}
	}
}

const instance = new database_pg();
export default instance;
