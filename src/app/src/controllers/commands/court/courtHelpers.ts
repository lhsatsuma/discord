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

import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelType,
    Colors,
    EmbedBuilder,
    type Guild,
} from 'discord.js';
import lang from '#includes/lang.ts';
import modelCourt, {type CourtCase, type CourtVote} from '#models/community_court.ts';

function evidenceDisplay(item: CourtCase['evidence'][number]): string
{
    return item.kind === 'text' ? item.content.slice(0, 1024) : `<${item.content}>`;
}

function evidenceName(index: number, kind: CourtCase['evidence'][number]['kind']): string
{
    return `${lang.translate('court', 'EVIDENCE_ITEM', [index + 1])} · ${lang.translate('court', `EVIDENCE_KIND_${kind.toUpperCase()}`)}`;
}

function votingRow(caseId: string)
{
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`court:${caseId}:innocent`).setLabel(lang.translate('court', 'VOTE_INNOCENT')).setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`court:${caseId}:guilty`).setLabel(lang.translate('court', 'VOTE_GUILTY')).setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`court:${caseId}:abstain`).setLabel(lang.translate('court', 'VOTE_ABSTAIN')).setStyle(ButtonStyle.Secondary)
    );
}

function trialEmbed(courtCase: CourtCase, counts: Record<CourtVote, number>, closed = false): EmbedBuilder
{
    const votes = counts.innocent + counts.guilty + counts.abstain;
    const embed = new EmbedBuilder()
        .setColor(closed ? Colors.Grey : Colors.Blurple)
        .setTitle(lang.translate('court', closed ? 'TRIAL_CLOSED_TITLE' : 'TRIAL_TITLE', [courtCase.case_number]))
        .setDescription(lang.translate('court', 'TRIAL_PARTIES', [courtCase.accuser_id, courtCase.accused_id]))
        .addFields(
            {name: lang.translate('court', 'TRIAL_ACCUSATION'), value: courtCase.accusation.slice(0, 1024)},
            {name: lang.translate('court', 'TRIAL_ARGUMENTS'), value: (courtCase.accusation_arguments || '—').slice(0, 1024)},
            {name: lang.translate('court', 'TRIAL_DEFENSE'), value: (courtCase.defense || '—').slice(0, 1024)},
            {name: lang.translate('court', 'TRIAL_VOTES'), value: lang.translate('court', 'TRIAL_VOTE_TOTALS', [counts.innocent, counts.guilty, counts.abstain, votes])}
        );
    if (courtCase.evidence.length) {
        embed.addFields(...courtCase.evidence.slice(0, 10).map((item, index) => ({
            name: `${lang.translate('court', 'TRIAL_EVIDENCE')} ${index + 1}`,
            value: evidenceDisplay(item),
        })));
    }
    if (courtCase.verdict) embed.addFields({name: lang.translate('court', 'TRIAL_VERDICT'), value: lang.translate('court', `VERDICT_${courtCase.verdict.toUpperCase()}`)});
    else if (closed) {
        const outcome = lang.translate('court', courtCase.status === 'declined' ? 'CASE_STATUS_DECLINED' : courtCase.status === 'cancelled' ? 'CASE_STATUS_CANCELLED' : 'TRIAL_CLOSED_NO_VERDICT');
        embed.addFields({name: lang.translate('court', 'TRIAL_VERDICT'), value: outcome});
    }
    if (closed && courtCase.closure_note) embed.addFields({name: lang.translate('court', 'TRIAL_ADMIN_NOTE'), value: courtCase.closure_note.slice(0, 1024)});
    if (!closed) embed.setFooter({text: lang.translate('court', 'TRIAL_FOOTER')});
    return embed;
}

function publicCaseEmbed(courtCase: CourtCase, counts: Record<CourtVote, number>): EmbedBuilder
{
    if (courtCase.status === 'voting') return trialEmbed(courtCase, counts);
    if (courtCase.status === 'closed' || courtCase.status === 'cancelled' || courtCase.status === 'declined') {
        return trialEmbed(courtCase, counts, true);
    }

    const embed = new EmbedBuilder()
        .setColor(Colors.Orange)
        .setTitle(lang.translate('court', 'CASE_OPEN_TITLE', [courtCase.case_number]))
        .setDescription(lang.translate('court', 'TRIAL_PARTIES', [courtCase.accuser_id, courtCase.accused_id]))
        .addFields(
            {name: lang.translate('court', 'TRIAL_ACCUSATION'), value: courtCase.accusation.slice(0, 1024)},
            {name: lang.translate('court', 'CASE_OPEN_STATUS'), value: lang.translate('court', courtCase.status === 'awaiting_accusation' ? 'CASE_AWAITING_ACCUSATION' : 'CASE_AWAITING_DEFENSE')},
        );
    if (courtCase.accusation_arguments) embed.addFields({name: lang.translate('court', 'TRIAL_ARGUMENTS'), value: courtCase.accusation_arguments.slice(0, 1024)});
    if (courtCase.evidence.length) {
        embed.addFields(...courtCase.evidence.slice(0, 10).map((item, index) => ({
            name: `${lang.translate('court', 'TRIAL_EVIDENCE')} ${index + 1}`,
            value: evidenceDisplay(item),
        })));
    }
    embed.setFooter({text: lang.translate('court', 'CASE_OPEN_FOOTER')});
    return embed;
}

export async function publishCaseNotice(guild: Guild, courtCase: CourtCase, channelId: string, model: modelCourt): Promise<boolean>
{
    const channel = await guild.channels.fetch(channelId).catch(() => null);
    if (!channel || channel.type !== ChannelType.GuildText || !channel.isSendable()) return false;
    const message = await channel.send({
        embeds: [publicCaseEmbed(courtCase, {innocent: 0, guilty: 0, abstain: 0})],
        allowedMentions: {parse: []},
    });
    try {
        await model.setMessage(courtCase.id, channel.id, message.id);
    } catch (error) {
        await message.delete().catch(() => null);
        throw error;
    }
    return true;
}

export async function refreshTrial(guild: Guild, courtCase: CourtCase, model: modelCourt): Promise<boolean>
{
    if (!courtCase.channel_id || !courtCase.message_id) return false;
    const channel = await guild.channels.fetch(courtCase.channel_id).catch(() => null);
    if (!channel || channel.type !== ChannelType.GuildText) return false;
    const message = await channel.messages.fetch(courtCase.message_id).catch(() => null);
    if (!message) return false;
    const voting = courtCase.status === 'voting';
    await message.edit({
        embeds: [publicCaseEmbed(courtCase, await model.counts(courtCase.id))],
        components: voting ? [votingRow(courtCase.id)] : [],
        allowedMentions: {parse: []},
    });
    return true;
}

export async function postReport(guild: Guild, channelId: string, courtCase: CourtCase, reporterId: string, reason: string): Promise<boolean>
{
    const channel = await guild.channels.fetch(channelId).catch(() => null);
    if (!channel || channel.type !== ChannelType.GuildText || !channel.isSendable()) return false;
    await channel.send({
        embeds: [new EmbedBuilder()
            .setColor(Colors.Orange)
            .setTitle(lang.translate('court', 'REPORT_TITLE', [courtCase.case_number]))
            .setDescription(lang.translate('court', 'REPORT_BODY', [reporterId, reason.slice(0, 1000)]))],
        allowedMentions: {parse: []},
    });
    return true;
}

