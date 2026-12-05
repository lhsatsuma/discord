<!--
Copyright (c) 2025 Luis Satsuma

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
-->

| Command | What it does |
|---|---|
| `/court help` | Explain the Community Court process, evidence limits, and rules. |
| `/court open {accused}` | Choose a guild member to open a case against, then fill in the accusation form. You can attach up to two text or link items and two images. You cannot target yourself or a bot. The case appears in the configured Community Court channel when submitted. |
| `/court accuse` | Add follow-up arguments or evidence to a case you opened. The case allows up to two text or link items and two images total. |
| `/court defend {case}` | Open a form to submit your defense. Leave it empty to see confirmation buttons before declining the case without a vote. |
| `/court evidence` | View the evidence for a case you participate in. |
| `/court vote` | Vote innocent, guilty, or abstain in an active trial. |
| `/court status` | Check whether a case is waiting for participation, in voting, or closed. |
| `/court history` | View recent completed cases. |
| `/court report` | Send a case report to the configured Community Court channel. |
| `/court cancel` | Cancel a case you opened; server administrators can also cancel abusive cases. |
| `/court close` | End an active trial early as the accuser or a server administrator. The verdict is calculated from votes already cast. |

### Case process

1. The accuser chooses the accused member and submits an accusation with optional evidence in a form.
2. The accused submits a defense in a form, or leaves it empty and confirms whether to decline.
3. Voting starts after the accused submits a defense. It ends after the period set by a server administrator.
4. Members vote with buttons on the case post. A tie has no majority.

### Who can vote

- The accuser and accused cannot vote.
- Each other member can vote once.

### Visibility and verdicts

- Court verdicts never apply moderation punishments.
- Reports are posted in the configured Court channel and visible to everyone who can access it.
