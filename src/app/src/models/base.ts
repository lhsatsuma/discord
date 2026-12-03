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

import {v7 as uuidV7} from 'uuid';
import type {PoolClient} from 'pg';
import database_pg from '#includes/database/database_pg.ts';
import log from '#includes/log.ts';
import type { fieldInterface } from '../interfaces/fieldInterface.ts';
export default class model_base
{
    table: string = '';
    bindParams: any[] = [];
    fields: Record<string, fieldInterface> = {};
    private transactionClient?: PoolClient;
    constructor()
    {
        return this;
    }

	resetFields()
	{
		Object.assign(this, Object.fromEntries(
			Object.keys(this.fields).map((column) => [column, undefined])
		));
		return this;
	}

	protected getPrimaryKeyColumn(): string | undefined
	{
		return Object.keys(this.fields).find((column) => this.fields[column].pk);
	}

	protected getFieldValues(values: Record<string, any> = {}): Record<string, any>
	{
		const fields: Record<string, any> = {};
		for (const column of Object.keys(this.fields)) {
			const value = Object.prototype.hasOwnProperty.call(values, column)
				? values[column]
				: Reflect.get(this, column);
			if (value !== undefined) {
				fields[column] = value;
			}
		}
		return fields;
	}

	async withTable<T>(table: string, fields: Record<string, fieldInterface>, operation: () => Promise<T>): Promise<T>
	{
		const previousTable = this.table;
		const previousFields = this.fields;
		this.table = table;
		this.fields = fields;
		try {
			return await operation();
		} finally {
			this.table = previousTable;
			this.fields = previousFields;
		}
	}

	async withTransactionFrom<T>(source: model_base, operation: () => Promise<T>): Promise<T>
	{
		if (!source.transactionClient) return operation();
		if (this.transactionClient) throw new Error(`A transaction is already active for ${this.table}.`);

		this.transactionClient = source.transactionClient;
		try {
			return await operation();
		} finally {
			this.transactionClient = undefined;
		}
	}

	async selectFrom(
		table: string,
		fields: Record<string, fieldInterface>,
		columns: string = '*',
		where: string = '',
		values: any[] = [],
		orderBy: string = '',
		limit: number = 0,
		groupBy: string = ''
	): Promise<any>
	{
		return this.withTable(table, fields, () => {
			this.resetBind();
			values.forEach(value => this.bind(value));
			return this.select(columns, [], where, orderBy, limit, groupBy);
		});
	}

	async updateFrom(
		table: string,
		fields: Record<string, fieldInterface>,
		values: Record<string, any>,
		where: string,
		whereValues: any[]
	): Promise<any>
	{
		return this.withTable(table, fields, () => this.updateWhere(values, where, whereValues));
	}

    async query(SQL: string, params: any[])
    {
		this.resetBind();
	    const result = this.transactionClient
	        ? await this.transactionClient.query(SQL, params)
	        : await database_pg.query(SQL, params);
        return result;
    }

	async beforeInsert(fields: Record<string, any>)
	{

		if(!fields.created_at){
			fields.created_at = new Date().toUTCString();
		}

		if(!fields.updated_at){
			fields.updated_at = new Date().toUTCString();
		}

		if(!fields.created_by){
			fields.created_by = 'SYSTEM';
		}
		
		return fields;
	}

    async insert(
        fields: Record<string, any> = {},
        onConflict?: {columns: string[]; updateColumns?: string[]; doNothing?: boolean}
    ): Promise<any>
    {
        try{
			fields = this.getFieldValues(fields);
			const primaryKey = this.getPrimaryKeyColumn();
            if(primaryKey && !fields[primaryKey]){
                fields[primaryKey] = uuidV7();
            }

			fields = await this.beforeInsert(fields);

			const columns = Object.keys(fields);
			const values = Object.values(fields);
			let SQL = `INSERT INTO ${this.table} (${columns.join(', ')}) VALUES (${values.map((_, i) => `$${i + 1}`).join(', ')})`;
			if (onConflict) {
				const allowedColumns = new Set(Object.keys(this.fields));
				if (onConflict.columns.some(column => !allowedColumns.has(column))) {
					throw new Error(`Invalid conflict column for ${this.table}.`);
				}
				if (onConflict.doNothing) {
					SQL += ` ON CONFLICT (${onConflict.columns.join(', ')}) DO NOTHING`;
				} else if (onConflict.updateColumns?.length) {
					if (onConflict.updateColumns.some(column => !allowedColumns.has(column))) {
						throw new Error(`Invalid conflict update column for ${this.table}.`);
					}
					SQL += ` ON CONFLICT (${onConflict.columns.join(', ')}) DO UPDATE SET ${onConflict.updateColumns.map(column => `${column} = EXCLUDED.${column}`).join(', ')}, updated_at = CURRENT_TIMESTAMP`;
				}
			}
			const result = await this.query(SQL, values);
			if (onConflict?.doNothing && result.rowCount !== 1) return false;
            return fields;
        }catch(e){
            log.warning('Error on database: '+e);
            return false;
        }
    }

	async beforeUpdate(fields: Record<string, any>)
	{
		fields.updated_at = new Date().toUTCString();

		return fields;
	}

	async update(fields: Record<string, any> = {}): Promise<any>
	{
		try{
			fields = this.getFieldValues(fields);
			fields = await this.beforeUpdate(fields);
			const primaryKey = this.getPrimaryKeyColumn();
			if(!primaryKey || !fields[primaryKey]){
				log.warning(`Cannot update ${this.table}: primary key is missing.`);
				return false;
			}

			const updateFields = Object.entries(fields).filter(
				([column]) => column !== primaryKey && column !== 'updated_at' && column !== 'created_by'
			);
			if(!updateFields.length){
				log.warning(`Cannot update ${this.table}: no fields to update.`);
				return false;
			}

			const params = updateFields.map(([, value]) => value);
			params.push(new Date().toUTCString());
			const setClause = [
				...updateFields.map(([column], index) => `${column} = $${index + 1}`),
				`updated_at = $${params.length}`
			].join(', ');
			params.push(fields[primaryKey]);
			await this.query(
				`UPDATE ${this.table} SET ${setClause} WHERE ${primaryKey} = $${params.length}`,
				params
			);
			const updatedFields = Object.fromEntries(updateFields);
			Object.assign(this, updatedFields);
			return {...updatedFields, [primaryKey]: fields[primaryKey]};
		}catch(e){
			log.warning('Error on database: '+e);
			return false;
		}
	}

	async updateWhere(fields: Record<string, any>, where: string, whereValues: any[]): Promise<any>
	{
		try {
			fields = this.getFieldValues(fields);
			const primaryKey = this.getPrimaryKeyColumn();
			if (!primaryKey || !fields[primaryKey]) {
				log.warning(`Cannot update ${this.table}: primary key is missing.`);
				return false;
			}

			const updateFields = Object.entries(fields).filter(
				([column]) => column !== primaryKey && column !== 'updated_at' && column !== 'created_by'
			);
			if (!updateFields.length) return false;

			const params = updateFields.map(([, value]) => value);
			params.push(new Date().toUTCString());
			const whereOffset = params.length;
			const adjustedWhere = where.replace(/\$(\d+)/g, (_match, index: string) => `$${Number(index) + whereOffset}`);
			params.push(...whereValues);
			const setClause = [
				...updateFields.map(([column], index) => `${column} = $${index + 1}`),
				`updated_at = $${whereOffset}`
			].join(', ');
			const result = await this.query(
				`UPDATE ${this.table} SET ${setClause} WHERE ${adjustedWhere}`,
				params
			);
			return result.rowCount === 1 ? {...Object.fromEntries(updateFields), [primaryKey]: fields[primaryKey]} : false;
		} catch (error) {
			log.warning(`Error updating ${this.table}: ${error}`);
			return false;
		}
	}

	async save(fields: Record<string, any> = {}): Promise<any>
	{
		const values = this.getFieldValues(fields);
		const primaryKey = this.getPrimaryKeyColumn();
		return primaryKey && values[primaryKey]
			? await this.update(values)
			: await this.insert(values);
	}

	async select(fields: string = '*', inner_join: any[] = [], where: string = '', order_by: string = '', limit: number = 0, group_by: string = ''): Promise<any>
    {
		try{
			let SQL = "SELECT "+fields+" FROM "+this.table;


			inner_join.forEach((ipt) => {
				SQL += ` ${ipt.type} ${ipt.table} ON ${ipt.on.join(' AND ')}`;
			});

			if (where) {
				if(!this.bindParams.length){
					log.warning('[SQL][SELECT] Warning: No bind parameters provided for WHERE clause. This may lead to SQL injection vulnerabilities.');
				}
				SQL += " WHERE " + where;
			}

			if (order_by) {
				SQL += " ORDER BY " + order_by;
			}

			if (group_by) {
				SQL += " GROUP BY " + group_by;
			}

			if (limit) {
				SQL += " LIMIT " + limit;
			}

			return await this.query(SQL, this.bindParams);
		}catch(e){
			log.warning('Error on database: '+e);
			throw new Error('Error on database: '+e);
		}
	}

	bind(bindValue: any)
	{
		this.bindParams.push(bindValue);
		return '$'+this.bindParams.length;
	}

	resetBind()
	{
		this.bindParams = [];
		return this;
	}

	async beginTransaction(): Promise<boolean>
	{
		if (this.transactionClient) return false;
		const client = await database_pg.createPool().connect();
		try {
			await client.query('BEGIN');
			this.transactionClient = client;
			return true;
		} catch (error) {
			client.release();
			throw error;
		}
	}

	async rollBack(): Promise<boolean>
	{
		const client = this.transactionClient;
		if (!client) return false;
		try {
			await client.query('ROLLBACK');
			return true;
		} finally {
			this.transactionClient = undefined;
			client.release();
		}
	}

	async commit(): Promise<boolean>
	{
		const client = this.transactionClient;
		if (!client) return false;
		try {
			await client.query('COMMIT');
			return true;
		} finally {
			this.transactionClient = undefined;
			client.release();
		}
	}
}
