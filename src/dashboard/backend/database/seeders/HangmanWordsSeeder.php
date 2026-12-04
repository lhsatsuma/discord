<?php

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

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class HangmanWordsSeeder extends Seeder
{
    /** @var list<array{category: string, difficulty: int, word: string, hints: list<string>}> */
    private const WORDS = [
        ['category' => '01a21312-b489-7095-8a30-44480fe2c4f5', 'difficulty' => 1, 'word' => 'apple', 'hints' => ['It is a fruit.', 'It can be red or green.', 'It grows on a tree.', 'A pie can be made with it.']],
        ['category' => '01a21312-b489-7095-8a30-44480fe2c4f5', 'difficulty' => 1, 'word' => 'bridge', 'hints' => ['It connects two places.', 'It can cross a river.', 'Cars often travel over it.', 'A famous one is the Golden Gate.']],
        ['category' => '01a21312-b489-7095-8a30-44480fe2c4f5', 'difficulty' => 1, 'word' => 'candle', 'hints' => ['It gives light.', 'It is made of wax.', 'It has a wick.', 'People often put it on a birthday cake.']],
        ['category' => '01a21312-b489-7095-8a30-44480fe2c4f5', 'difficulty' => 2, 'word' => 'telescope', 'hints' => ['It helps you see far away.', 'Astronomers use it.', 'It can reveal details on the Moon.', 'Galileo used an early version.']],
        ['category' => '01a21312-b489-7095-8a30-44480fe2c4f5', 'difficulty' => 2, 'word' => 'volcano', 'hints' => ['It is found in the Earth’s crust.', 'It may release lava.', 'Mount Etna is one.', 'It can be active or dormant.']],
        ['category' => '01a21312-b489-7095-8a30-44480fe2c4f5', 'difficulty' => 2, 'word' => 'keyboard', 'hints' => ['You use it to enter text.', 'It has many keys.', 'It is used with a computer.', 'QWERTY is a common layout.']],
        ['category' => '01a21312-b489-7095-8a30-44480fe2c4f5', 'difficulty' => 3, 'word' => 'constellation', 'hints' => ['It is seen in the night sky.', 'It is made of stars.', 'Orion is one example.', 'Its name comes from Latin.']],
        ['category' => '01a21312-b489-7095-8a30-44480fe2c4f5', 'difficulty' => 3, 'word' => 'labyrinth', 'hints' => ['It is a kind of puzzle.', 'It has many paths.', 'You can get lost inside one.', 'A maze is a similar structure.']],
        ['category' => '01a21312-b489-7095-8a30-44480fe2c4f5', 'difficulty' => 3, 'word' => 'electricity', 'hints' => ['It powers many devices.', 'It can travel through wires.', 'Lightning is a natural display of it.', 'It is measured in volts.']],
        ['category' => '01a21348-94aa-7eae-ba09-829334cba03f', 'difficulty' => 1, 'word' => 'banana', 'hints' => ['É uma fruta.', 'Tem casca amarela quando madura.', 'Macacos são associados a ela.', 'Pode ser usada em vitaminas.']],
        ['category' => '01a21348-94aa-7eae-ba09-829334cba03f', 'difficulty' => 1, 'word' => 'janela', 'hints' => ['Fica na parede de uma casa.', 'Pode ser aberta para ventilar.', 'Geralmente tem vidro.', 'Por ela podemos olhar para fora.']],
        ['category' => '01a21348-94aa-7eae-ba09-829334cba03f', 'difficulty' => 1, 'word' => 'estrela', 'hints' => ['Brilha no céu.', 'O Sol é uma delas.', 'Pode ter cinco pontas em desenhos.', 'É vista à noite.']],
        ['category' => '01a21348-94aa-7eae-ba09-829334cba03f', 'difficulty' => 2, 'word' => 'biblioteca', 'hints' => ['É um lugar de leitura.', 'Guarda muitos livros.', 'Pode emprestar obras.', 'Silêncio costuma ser recomendado nela.']],
        ['category' => '01a21348-94aa-7eae-ba09-829334cba03f', 'difficulty' => 2, 'word' => 'cachoeira', 'hints' => ['É uma queda natural.', 'Tem água corrente.', 'Pode ser encontrada em rios.', 'Muitas pessoas visitam para nadar.']],
        ['category' => '01a21348-94aa-7eae-ba09-829334cba03f', 'difficulty' => 2, 'word' => 'girassol', 'hints' => ['É uma planta.', 'Tem pétalas amarelas.', 'Seu nome menciona o Sol.', 'Suas sementes podem ser comidas.']],
        ['category' => '01a21348-94aa-7eae-ba09-829334cba03f', 'difficulty' => 3, 'word' => 'paralelepipedo', 'hints' => ['É um sólido geométrico.', 'Tem seis faces.', 'Suas faces são paralelogramos.', 'Um tijolo pode ter esse formato.']],
        ['category' => '01a21348-94aa-7eae-ba09-829334cba03f', 'difficulty' => 3, 'word' => 'extraordinario', 'hints' => ['É um adjetivo.', 'Descreve algo fora do comum.', 'Pode ser usado como elogio.', 'É o oposto de ordinário.']],
        ['category' => '01a21348-94aa-7eae-ba09-829334cba03f', 'difficulty' => 3, 'word' => 'arquitetura', 'hints' => ['Está ligada a construções.', 'Planeja espaços e edifícios.', 'Pode ser uma profissão.', 'Seus projetos podem virar prédios.']],
    ];

    public function run(): void
    {
        foreach (self::WORDS as $entry) {
            DB::table('hangman_words')->insertOrIgnore([
                'id' => (string) Str::uuid(),
                'created_by' => 'SYSTEM',
                'category' => $entry['category'],
                'difficulty' => $entry['difficulty'],
                'word' => $entry['word'],
                'max_trys' => 6,
                'approved' => true,
            ]);

            $wordId = DB::table('hangman_words')
                ->where('category', $entry['category'])
                ->where('difficulty', $entry['difficulty'])
                ->where('word', $entry['word'])
                ->value('id');

            foreach ($entry['hints'] as $index => $hint) {
                DB::table('hangman_hints')->insertOrIgnore([
                    'id' => (string) Str::uuid(),
                    'created_by' => 'SYSTEM',
                    'word' => $wordId,
                    'position' => $index + 1,
                    'hint' => $hint,
                ]);
            }
        }
    }
}
