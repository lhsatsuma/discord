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
import database_pg from '#includes/database/database_pg.ts';
import log from '#includes/log.ts';
import type { fieldInterface } from '#interfaces/fieldInterface.ts';

export type saveOptions = {
	forceInsert?: boolean;
	where?: {sql: string; values: any[]};
};
export default class model_base
{
    table: string = '';
    bindParams: any[] = [];
    fields: Record<string, fieldInterface> = {};
    private transactionId?: symbol;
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

    private async query(SQL: string, params: any[])
    {
		this.resetBind();
	    const result = await database_pg.query(SQL, params, this.transactionId);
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

	private async insertRecord(fields: Record<string, any>): Promise<any>
    {
        try{
			fields = this.getFieldValues(fields);
			const primaryKey = this.getPrimaryKeyColumn();
            if(primaryKey && !fields[primaryKey]){
                fields[primaryKey] = uuidV7();
            }

			fields = await this.beforeInsert(fields);

			const columns = Object.keys(fields);
			if (!columns.length) {
				log.warning(`Cannot insert into ${this.table}: no fields were provided.`);
				return false;
			}
			const values = Object.values(fields);
			let SQL = `INSERT INTO ${this.table} (${columns.join(', ')}) VALUES (${values.map((_, i) => `$${i + 1}`).join(', ')})`;
			const result = await this.query(SQL, values);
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

	private async updateRecord(fields: Record<string, any>, where?: saveOptions['where']): Promise<any>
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
			const primaryKeyParam = params.length + 1;
			params.push(fields[primaryKey]);
			let whereClause = `${primaryKey} = $${primaryKeyParam}`;
			if (where) {
				const whereOffset = params.length;
				const adjustedWhere = where.sql.replace(/\$(\d+)/g, (_match, index: string) => `$${Number(index) + whereOffset}`);
				whereClause += ` AND (${adjustedWhere})`;
				params.push(...where.values);
			}
			const result = await this.query(
				`UPDATE ${this.table} SET ${setClause} WHERE ${whereClause}`,
				params
			);
			if (result.rowCount !== 1) return false;
			const updatedFields = Object.fromEntries(updateFields);
			Object.assign(this, updatedFields);
			return {...updatedFields, [primaryKey]: fields[primaryKey]};
		}catch(e){
			log.warning('Error on database: '+e);
			return false;
		}
	}

	async save(fields: Record<string, any> = {}, options: saveOptions = {}): Promise<any>
	{
		const values = this.getFieldValues(fields);
		const primaryKey = this.getPrimaryKeyColumn();
		return !options.forceInsert && primaryKey && values[primaryKey]
			? await this.updateRecord(values, options.where)
			: await this.insertRecord(values);
	}

	async deleteByPrimaryKey(value: unknown): Promise<boolean>
	{
		const primaryKey = this.getPrimaryKeyColumn();
		if (!primaryKey) throw new Error(`Cannot delete from ${this.table}: primary key is not defined.`);
		if (value === undefined || value === null) {
			throw new Error(`Cannot delete from ${this.table}: primary key value is missing.`);
		}

		try {
			const result = await this.query(
				`DELETE FROM ${this.table} WHERE ${primaryKey} = $1`,
				[value]
			);
			return result.rowCount === 1;
		} catch (error) {
			log.warning(`Could not delete a record from ${this.table}: ${error}`);
			throw new Error(`Could not delete a record from ${this.table}: ${error}`);
		}
	}

	async select(fields: string = '*', inner_join: any[] = [], where: string = '', order_by: string = '', limit: number = 0, group_by: string = '', returning: string = ''): Promise<any>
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

			if (group_by) {
				SQL += " GROUP BY " + group_by;
			}

			if (order_by) {
				SQL += " ORDER BY " + order_by;
			}

			if (limit) {
				SQL += " LIMIT " + limit;
			}

			if(returning){
				SQL += " RETURNING " + returning;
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
		if (this.transactionId) return false;
		this.transactionId = await database_pg.beginTransaction();
		return true;
	}

	async rollBack(): Promise<boolean>
	{
		const transactionId = this.transactionId;
		if (!transactionId) return false;
		try {
			return await database_pg.rollBack(transactionId);
		} finally {
			this.transactionId = undefined;
		}
	}

	async commit(): Promise<boolean>
	{
		const transactionId = this.transactionId;
		if (!transactionId) return false;
		try {
			return await database_pg.commit(transactionId);
		} finally {
			this.transactionId = undefined;
		}
	}
}
