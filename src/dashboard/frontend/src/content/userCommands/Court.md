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
| `/court open` | Publicly open a case about another member with a short reason. You cannot target yourself or a bot. The case appears in the configured Community Court channel right away. |
| `/court accuse` | Add your arguments, up to two text or link items, and up to two images to a case. |
| `/court defend` | Send a public response. Run it without a statement to decline participation; the public case is then closed without a vote. |
| `/court evidence` | View the evidence for a case you participate in. |
| `/court vote` | Vote innocent, guilty, or abstain in an active trial. |
| `/court status` | Check whether a case is waiting for participation, in voting, or closed. |
| `/court history` | View recent completed cases. |
| `/court report` | Send a case report to the configured Community Court channel. |
| `/court cancel` | Cancel a case you opened; server administrators can also cancel abusive cases. |
| `/court close` | End an active trial early as the accuser or a server administrator. The verdict is calculated from votes already cast. |

Cases are public from opening, including the initial summary. The accuser can add arguments and evidence, and the accused can respond or decline. Voting starts only after both sides contribute. The accused and accuser cannot vote, and each other member can vote once. Voting appears as buttons on the case post and ends after the period configured by a server administrator. Ties have no majority. Court verdicts never apply moderation punishments. Reports are posted to the configured Community Court channel, so people with access to that channel can see them.
