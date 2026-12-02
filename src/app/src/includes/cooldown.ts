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

class cooldown
{
	cdMessages: Record<string, {user: string; command: string; cooldown: number; expires: Date}> = {};
	constructor()
	{
	}
	insertUserCd(user: string, command: string, cd: number)
    {
		let key_cd = user+command;
		let expires = new Date();
		expires.setSeconds(expires.getSeconds() + cd);
        this.cdMessages[key_cd] = {user: user, command: command, cooldown: cd, expires: expires};
        setTimeout(() => {
            // Removes the user from the set after a minute
            delete this.cdMessages[key_cd];
          }, cd * 1000);
    }
	checkUserCd(user: string, command: string)
	{
		let key_cd = user+command;
		if(typeof this.cdMessages[key_cd] != 'undefined'){
			let expires = this.cdMessages[key_cd].expires;
			let t2 = new Date();
			let dif = expires.getTime() - t2.getTime();
			let dif_sec = Math.floor(Math.abs(dif / 1000));
			if(dif_sec > 1){
				return dif_sec;
			}
		}
		return 0;
	}
}

const instance = new cooldown();
export default instance;