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
| `/trivia help` | Show enabled categories, daily limit, difficulty levels, timer, and scoring rules. |
| `/trivia play` | Answer a random question at the difficulty you choose. |
| `/ranking` | Show the server's top 10 members by points across all games, plus your position and points when you are outside the top 10. |

Each question has a 60-second timer that starts as soon as the question is sent. Maximum points equal the difficulty multiplied by 100. A correct answer earns at least half that maximum, with a speed bonus that scales across the 55 seconds after the 5-second minimum scoring time. A fast answer can earn the full maximum. The answer result shows points earned and the maximum possible points. Incorrect answers earn zero points, and the correct answer is shown after a wrong guess or timeout. Timed-out questions count as completed and do not award points.

Earned Trivia points contribute to the server-wide game ranking shown with `/ranking`. The server administrator chooses the question categories and a daily limit of 1 to 20 questions per player in the dashboard. Questions are random. If the selected difficulty has no unanswered questions but other difficulties still do, the bot lists the available difficulties. Previously completed questions can repeat only after the player has answered or timed out on every question in the enabled categories across all difficulties.
