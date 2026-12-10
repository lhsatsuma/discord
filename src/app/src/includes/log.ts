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

import fs from 'fs';
import path from 'node:path';
import config from '#includes/config.ts';
export const logLevelInterface ={
	debug: 1,
	info: 2,
	warn: 4,
	error: 8,
	fatal: 16
}
export type logLevelInterface = typeof logLevelInterface[keyof typeof logLevelInterface];
import Colors from 'colors';

class log
{
    fileName: string;
	basePath = '';
	datePath = '';
	absolutPath = '';
	logLevel: logLevelInterface;
	private readonly pendingWrites = new Map<string, string[]>();
	private writeQueue: Promise<void> = Promise.resolve();
	private flushScheduled = false;
    constructor(fileName: string)
    {
        this.fileName = fileName.toString() + '.log';
		this.logLevel = logLevelInterface[config.LOG_LEVEL as keyof typeof logLevelInterface];
		process.once('SIGINT', this.flushBeforeExit);
		process.once('SIGTERM', this.flushBeforeExit);
    }

	private flushBeforeExit = (signal: NodeJS.Signals): void => {
		this.fatal(`Process is shutting down after receiving ${signal}.`);
		void this.flush().finally(() => process.exit(signal === 'SIGINT' ? 130 : 143));
	};

    getDatePath(dateFormat: Date | null = null)
	{
		if(!dateFormat){
			dateFormat = new Date();
		}
		return dateFormat.getFullYear()+(dateFormat.getMonth()+1).toString().padStart(2, '0')+dateFormat.getDate().toString().padStart(2, '0');
	}
    setBasePath()
	{
		if(this.datePath === this.getDatePath()){
			return this;
		}

		this.datePath = this.getDatePath();
		this.basePath = path.resolve(process.cwd(), config.LOG_DIR, this.datePath) + path.sep;
		this.absolutPath = path.join(this.basePath, this.fileName);

		return this;
	}

	private scheduleFlush(): void
	{
		if (this.flushScheduled) return;
		this.flushScheduled = true;
		setImmediate(() => this.flushWrites());
	}

	private flushWrites(): void
	{
		this.flushScheduled = false;
		const batches = [...this.pendingWrites.entries()];
		this.pendingWrites.clear();

		for (const [filePath, lines] of batches) {
			const content = lines.join('');
			this.writeQueue = this.writeQueue.then(async () => {
				await fs.promises.mkdir(path.dirname(filePath), {recursive: true});
				await fs.promises.appendFile(filePath, content, 'utf8');
			}).catch((error: unknown) => {
				console.error('Could not write the bot log file:', error);
			});
		}
	}

	async flush(): Promise<void>
	{
		this.flushWrites();
		await this.writeQueue;
	}

    private add(str: string, options: {level: string; echo: boolean; die: boolean} = {level: '', echo: false, die: false})
	{

		let date = new Date();
		
		str = date.toLocaleString(config.DISCORD_BOT_LOCALE) + ' ['+options.level.padEnd(5, ' ')+'] '+str;

		this.setBasePath();
		const lines = this.pendingWrites.get(this.absolutPath) ?? [];
		lines.push(str + '\n');
		this.pendingWrites.set(this.absolutPath, lines);
		this.scheduleFlush();
		
		if(options.echo){
			switch(options.level){
				case 'INFO':
					console.log(Colors.cyan(str));
					break;
				case 'WARN':
					console.log(Colors.yellow(str));
					break;
				case 'ERROR':
					console.log(Colors.red(str));
					break;
				case 'FATAL':
					console.log(Colors.magenta(str));
					break;
				default:
					console.log(Colors.gray(str));
					break;
			}
		}
		
		if(options.die){
			this.flushWrites();
			void this.writeQueue.finally(() => process.exit(1));
		}
		return str;
	}

    debug(str: string)
	{
		if(this.logLevel >= 2){
			return true;
		}
		return this.add(str, {
            level: 'DEBUG',
            echo: true,
            die: false
        });
	}
	
	info(str: string)
	{
		if(this.logLevel >= 4){
			return true;
		}
		return this.add(str, {
            level: 'INFO',
            echo: true,
            die: false
        });
	}
	
	warning(str: string)
	{
		if(this.logLevel >= 8){
			return true;
		}
		return this.add(str, {
            level: 'WARN',
            echo: true,
            die: false
        });
	}
	
	err(str: string)
	{
		if(this.logLevel > logLevelInterface.error){
			return true;
		}
		return this.add(str, {
            level: 'ERROR',
            echo: true,
            die: false
        });
	}
	
	fatal(str: string)
	{
		return this.add(str, {
            level: 'FATAL',
            echo: true,
            die: true
        });
	}


	getPruneLogs()
	{
		let pathsDelete: Record<string, any> = [];
		//Check if config is valid
		if(config.LOG_DAYS_PRUNE <= 0){
			return pathsDelete;
		}
		

		let datePrune = new Date();
		datePrune.setDate(datePrune.getDate() - config.LOG_DAYS_PRUNE);
		let dateFormat = this.getDatePath(datePrune);

		let basePath = path.resolve(process.cwd(), config.LOG_DIR);


		let datesFind: string[] = fs.readdirSync(path.resolve(process.cwd(), config.LOG_DIR));

		datesFind.forEach((date, idx) => {
			if(date <= dateFormat){
				pathsDelete.push(path.resolve(basePath, date));
			}
		});
		
		return pathsDelete;
	}
}
const instance = new log(global.entryMode);

export default instance;
