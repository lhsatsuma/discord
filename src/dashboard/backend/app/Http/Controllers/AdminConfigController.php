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

namespace App\Http\Controllers;

use App\Lib\DiscordApi;
use App\Lib\DiscordRateLimitException;
use App\Lib\DiscordUnauthorizedException;
use App\Models\AdminChannel;
use App\Models\BirthdayChannel;
use App\Models\ForbiddenChannel;
use App\Models\Server;
use App\Models\ServerConfig;
use App\Models\TriviaCategory;
use App\Models\TriviaMember;
use App\Services\DashboardGuilds;
use App\Services\TwitchEventSub;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Redis;
use Illuminate\Validation\ValidationException;
use Throwable;

class AdminConfigController extends Controller
{
    private const MAX_DELETE_PERIOD = 10080;

    private const MAX_MUTE_DAYS = 28;

    private const MAX_WELCOME_MESSAGE = 2000;

    private const DEFAULT_AUTOBAN_DELETE_PERIOD_MINUTES = 60;

    private const DEFAULT_AUTOBAN_MUTE_DAYS = 7;

    private const DEFAULT_LOCALE = 'en-US';

    private const SUPPORTED_LOCALES = ['en-US', 'pt-BR'];

    public function servers(Request $request, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guilds, $error] = $this->verifiedGuilds($request, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        return response()->json(['servers' => $guilds]);
    }

    public function show(Request $request, string $serverId, DiscordApi $discordApi, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guilds, $error] = $this->verifiedGuilds($request, $dashboardGuilds);
        if ($error) {
            return $error;
        }
        $guild = collect($guilds)->firstWhere('id', $serverId);
        if (! $guild) {
            return response()->json(['message' => 'You no longer have permission to manage this server.'], 403);
        }

        try {
            if (! config('services.discord.bot_token')) {
                Log::error('Discord bot token is required to list server channels.');

                return response()->json(['message' => 'Server channel access is not configured.'], 503);
            }
            $settings = Server::findActive($serverId);
            if (! $settings) {
                return response()->json(['message' => 'This server is not configured for the bot.'], 404);
            }
            $serverConfig = ServerConfig::valuesForServer($serverId, [
                'reddit_odd_memes', 'subreddits_memes',
                'autoban_del_period', 'autoban_punishment', 'autoban_mute_days',
                'send_voice_update', 'welcome_message_active', 'welcome_channel_id', 'welcome_message',
                'locale', 'trivia_categories',
                'twitch_broadcasters', 'twitch_channel_id',
                'twitch_broadcaster_channels',
                'twitch_notification_message', 'twitch_mention_role_id',
                'court_channel_id', 'court_vote_hours',
                'music_enabled', 'music_sources',
            ]);
            $configValue = static function (string $code) use ($serverConfig): ?string {
                $config = $serverConfig->get($code);

                return $config?->long_value ?? $config?->value;
            };
            $twitchChannels = json_decode($configValue('twitch_broadcaster_channels') ?? '[]', true);
            $twitchChannels = is_array($twitchChannels) ? array_values(array_filter($twitchChannels, 'is_string')) : [];
            $musicSources = json_decode($configValue('music_sources') ?? '["youtube","soundcloud"]', true);
            $musicSources = is_array($musicSources)
                ? array_values(array_intersect(
                    ['youtube', 'soundcloud'],
                    array_unique(array_filter($musicSources, 'is_string')),
                ))
                : ['youtube', 'soundcloud'];
            if ($musicSources === []) {
                $musicSources = ['youtube', 'soundcloud'];
            }
            $locale = $configValue('locale');
            $locale = in_array($locale, self::SUPPORTED_LOCALES, true) ? $locale : self::DEFAULT_LOCALE;
            $availableTriviaCategoryIds = TriviaCategory::idsForLocale($locale);
            $triviaCategoryIds = json_decode($configValue('trivia_categories') ?? 'null', true);
            if (! is_array($triviaCategoryIds)) {
                $triviaCategoryIds = $availableTriviaCategoryIds;
            } else {
                $triviaCategoryIds = array_values(array_intersect(
                    array_filter($triviaCategoryIds, 'is_string'),
                    $availableTriviaCategoryIds,
                ));
                if ($triviaCategoryIds === []) {
                    $triviaCategoryIds = $availableTriviaCategoryIds;
                }
            }
            $channels = $discordApi->botGuildChannels($serverId);
            $roleOptionsError = null;
            try {
                $roles = $discordApi->botGuildRoles($serverId);
            } catch (Throwable $error) {
                Log::warning('Could not load server roles for Twitch alert settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);
                $roles = [];
                $roleOptionsError = 'Could not load roles. Make sure the bot has the Manage Roles permission.';
            }

            return response()->json([
                'server' => $guild,
                'config' => [
                    'locale' => $locale,
                    'reddit_odd_memes' => (int) ($configValue('reddit_odd_memes') ?? 5),
                    'subreddits_memes' => preg_split('/[,\r\n]/', $configValue('subreddits_memes') ?? '', -1, PREG_SPLIT_NO_EMPTY) ?: [],
                    'autoban_del_period' => (int) ($configValue('autoban_del_period') ?? self::DEFAULT_AUTOBAN_DELETE_PERIOD_MINUTES),
                    'autoban_punishment' => $configValue('autoban_punishment') ?? 'ban',
                    'autoban_mute_days' => (int) ($configValue('autoban_mute_days') ?? self::DEFAULT_AUTOBAN_MUTE_DAYS),
                    'send_voice_update' => filter_var($configValue('send_voice_update') ?? false, FILTER_VALIDATE_BOOLEAN),
                    'welcome_message_active' => filter_var($configValue('welcome_message_active') ?? false, FILTER_VALIDATE_BOOLEAN),
                    'welcome_channel_id' => $configValue('welcome_channel_id'),
                    'welcome_message' => $configValue('welcome_message') ?? '',
                    'trivia_categories' => array_values(array_filter($triviaCategoryIds, 'is_string')),
                    'admin_channels' => AdminChannel::channelIdsForServer($serverId),
                    'forbidden_channels' => ForbiddenChannel::channelIdsForServer($serverId),
                    'birthday_channels' => BirthdayChannel::channelIdsForServer($serverId),
                    'twitch_broadcasters' => $twitchChannels,
                    'twitch_channel_id' => $configValue('twitch_channel_id'),
                    'twitch_notification_message' => $configValue('twitch_notification_message') ?? '',
                    'twitch_mention_role_id' => $configValue('twitch_mention_role_id'),
                    'court_channel_id' => $configValue('court_channel_id'),
                    'court_vote_hours' => (int) ($configValue('court_vote_hours') ?? 24),
                    'music_enabled' => filter_var($configValue('music_enabled') ?? true, FILTER_VALIDATE_BOOLEAN),
                    'music_sources' => $musicSources,
                ],
                'trivia_categories' => TriviaCategory::catalog()->map(static fn (TriviaCategory $category): array => [
                    'id' => (string) $category->id,
                    'short_description' => (string) $category->short_description,
                    'description' => (string) $category->description,
                    'locale' => (string) $category->locale,
                    'approved' => (bool) $category->approved,
                ])->all(),
                'channels' => array_values(array_map(static fn (array $channel): array => [
                    'id' => (string) $channel['id'], 'name' => (string) $channel['name'],
                ], array_filter($channels, static fn ($channel): bool => is_array($channel) && ($channel['type'] ?? null) === 0))),
                'roles' => array_values(array_map(static fn (array $role): array => [
                    'id' => (string) $role['id'], 'name' => (string) $role['name'],
                ], array_filter($roles, static fn ($role): bool => is_array($role)
                    && isset($role['id'], $role['name'])
                    && (string) $role['id'] !== $serverId
                    && ! ($role['managed'] ?? false)))),
                'role_options_error' => $roleOptionsError,
            ]);
        } catch (Throwable $error) {
            Log::error('Could not load server configuration.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not load server configuration.'], 500);
        }
    }

    public function update(Request $request, string $serverId, DiscordApi $discordApi, DashboardGuilds $dashboardGuilds, TwitchEventSub $twitchEventSub): JsonResponse
    {
        [$guilds, $error] = $this->verifiedGuilds($request, $dashboardGuilds);
        if ($error) {
            return $error;
        }
        if (! collect($guilds)->contains('id', $serverId)) {
            return response()->json(['message' => 'You no longer have permission to manage this server.'], 403);
        }

        try {
            $data = $request->validate([
                'locale' => ['sometimes', 'in:'.implode(',', self::SUPPORTED_LOCALES)],
                'reddit_odd_memes' => ['sometimes', 'integer', 'between:0,10'],
                'subreddits_memes' => ['sometimes', 'array', 'max:100'],
                'subreddits_memes.*' => ['string', 'regex:/^[A-Za-z0-9_]{2,21}$/'],
                'autoban_del_period' => ['sometimes', 'integer', 'between:0,'.self::MAX_DELETE_PERIOD],
                'autoban_punishment' => ['sometimes', 'in:ban,mute'],
                'autoban_mute_days' => ['sometimes', 'integer', 'between:1,'.self::MAX_MUTE_DAYS],
                'send_voice_update' => ['sometimes', 'boolean'],
                'welcome_message_active' => ['sometimes', 'boolean'],
                'welcome_channel_id' => ['sometimes', 'nullable', 'string', 'regex:/^[0-9]{17,20}$/'],
                'welcome_message' => ['sometimes', 'nullable', 'string', 'max:'.self::MAX_WELCOME_MESSAGE],
                'trivia_categories' => ['sometimes', 'array', 'min:1', 'max:100'],
                'trivia_categories.*' => ['required', 'string', 'uuid', 'distinct'],
                'twitch_broadcasters' => ['sometimes', 'array', 'max:100'],
                'twitch_broadcasters.*' => ['required', 'string', 'regex:~^(?:https?://)?(?:www\\.)?twitch\\.tv/[A-Za-z0-9_]{1,25}/?$~i', 'distinct'],
                'twitch_channel_id' => ['sometimes', 'nullable', 'string', 'regex:/^[0-9]{17,20}$/'],
                'twitch_notification_message' => ['sometimes', 'nullable', 'string', 'max:1800'],
                'twitch_mention_role_id' => ['sometimes', 'nullable', 'string', 'regex:/^[0-9]{17,20}$/'],
                'admin_channels' => ['sometimes', 'array', 'max:500'],
                'admin_channels.*' => ['required', 'string', 'regex:/^[0-9]{17,20}$/', 'distinct'],
                'forbidden_channels' => ['sometimes', 'array', 'max:500'],
                'forbidden_channels.*' => ['required', 'string', 'regex:/^[0-9]{17,20}$/', 'distinct'],
                'birthday_channels' => ['sometimes', 'array', 'max:500'],
                'birthday_channels.*' => ['required', 'string', 'regex:/^[0-9]{17,20}$/', 'distinct'],
                'court_channel_id' => ['sometimes', 'nullable', 'string', 'regex:/^[0-9]{17,20}$/'],
                'court_vote_hours' => ['sometimes', 'integer', 'between:1,168'],
                'music_enabled' => ['sometimes', 'boolean'],
                'music_sources' => ['sometimes', 'array', 'min:1', 'max:2'],
                'music_sources.*' => ['required', 'string', 'in:youtube,soundcloud', 'distinct'],
            ]);
            if ($data === []) {
                throw ValidationException::withMessages(['config' => 'Submit at least one server setting to save.']);
            }

            $currentConfig = ServerConfig::valuesForServer($serverId, [
                'locale', 'trivia_categories', 'welcome_message_active', 'welcome_channel_id', 'welcome_message',
            ]);
            $currentConfigValue = static function (string $code) use ($currentConfig): ?string {
                $config = $currentConfig->get($code);

                return $config?->long_value ?? $config?->value;
            };
            $locale = $data['locale'] ?? $currentConfigValue('locale') ?? self::DEFAULT_LOCALE;
            if (array_key_exists('trivia_categories', $data)) {
                $availableTriviaCategoryIds = TriviaCategory::idsForLocale($locale);
                if (array_diff($data['trivia_categories'], $availableTriviaCategoryIds) !== []) {
                    throw ValidationException::withMessages([
                        'trivia_categories' => 'Choose trivia categories available for the selected server language.',
                    ]);
                }
            }

            $broadcasterChannels = null;
            $broadcasterIds = null;
            if (array_key_exists('twitch_broadcasters', $data)) {
                try {
                    $resolvedBroadcasters = $twitchEventSub->resolveBroadcasterChannels($data['twitch_broadcasters']);
                    $broadcasterChannels = array_keys($resolvedBroadcasters);
                    $broadcasterIds = array_values($resolvedBroadcasters);
                } catch (Throwable $error) {
                    throw ValidationException::withMessages(['twitch_broadcasters' => $error->getMessage()]);
                }
            }

            $welcomeFields = ['welcome_message_active', 'welcome_channel_id', 'welcome_message'];
            $welcomeWasChanged = collect($welcomeFields)->contains(static fn (string $field): bool => array_key_exists($field, $data));
            $welcomeActive = array_key_exists('welcome_message_active', $data)
                ? (bool) $data['welcome_message_active']
                : filter_var($currentConfigValue('welcome_message_active') ?? false, FILTER_VALIDATE_BOOLEAN);
            $welcomeChannelId = array_key_exists('welcome_channel_id', $data)
                ? $data['welcome_channel_id']
                : $currentConfigValue('welcome_channel_id');
            $welcomeMessage = (string) (array_key_exists('welcome_message', $data)
                ? ($data['welcome_message'] ?? '')
                : ($currentConfigValue('welcome_message') ?? ''));
            if ($welcomeWasChanged && $welcomeActive && (empty($welcomeChannelId) || trim($welcomeMessage) === '')) {
                throw ValidationException::withMessages(['welcome_message' => 'Enabled welcome messages need a channel and message.']);
            }
            if ($welcomeWasChanged && strlen(mb_convert_encoding(str_replace('[@user]', '<@18446744073709551615>', $welcomeMessage), 'UTF-16LE')) / 2 > self::MAX_WELCOME_MESSAGE) {
                throw ValidationException::withMessages(['welcome_message' => 'The rendered welcome message is too long.']);
            }

            $channelFields = ['welcome_channel_id', 'twitch_channel_id', 'court_channel_id', 'admin_channels', 'forbidden_channels', 'birthday_channels'];
            $needsChannelValidation = $welcomeWasChanged || collect($channelFields)->contains(static fn (string $field): bool => array_key_exists($field, $data));
            $availableChannelIds = collect();
            if ($needsChannelValidation) {
                $availableChannelIds = collect($discordApi->botGuildChannels($serverId))
                    ->filter(static fn ($channel): bool => is_array($channel) && ($channel['type'] ?? null) === 0)
                    ->pluck('id')
                    ->map(static fn ($id): string => (string) $id);
            }
            foreach (['admin_channels', 'forbidden_channels', 'birthday_channels'] as $field) {
                if (array_key_exists($field, $data) && collect($data[$field])->diff($availableChannelIds)->isNotEmpty()) {
                    throw ValidationException::withMessages([$field => 'Choose text channels from this server.']);
                }
            }
            if ($welcomeWasChanged && $welcomeActive && ! $availableChannelIds->contains((string) $welcomeChannelId)) {
                throw ValidationException::withMessages(['welcome_channel_id' => 'Choose a text channel from this server.']);
            }
            if (! empty($data['twitch_channel_id']) && ! $availableChannelIds->contains((string) $data['twitch_channel_id'])) {
                throw ValidationException::withMessages(['twitch_channel_id' => 'Choose a text channel from this server.']);
            }
            if (! empty($data['court_channel_id']) && ! $availableChannelIds->contains((string) $data['court_channel_id'])) {
                throw ValidationException::withMessages(['court_channel_id' => 'Choose a text channel from this server.']);
            }
            if (array_key_exists('twitch_mention_role_id', $data) && ! empty($data['twitch_mention_role_id'])) {
                try {
                    $availableRoleIds = collect($discordApi->botGuildRoles($serverId))
                        ->filter(static fn ($role): bool => is_array($role) && ! ($role['managed'] ?? false))
                        ->pluck('id')->map(static fn ($id): string => (string) $id);
                } catch (Throwable $error) {
                    throw ValidationException::withMessages(['twitch_mention_role_id' => 'Could not verify server roles. Make sure the bot has the Manage Roles permission.']);
                }
                if (! $availableRoleIds->contains((string) $data['twitch_mention_role_id'])) {
                    throw ValidationException::withMessages(['twitch_mention_role_id' => 'Choose a role from this server.']);
                }
            }

            $identity = $request->attributes->get('dashboard.session')['identity'];
            $userId = (string) $identity['id'];
            $configValues = [];
            if (array_key_exists('locale', $data)) {
                $configValues['locale'] = ['string', $data['locale']];
            }
            if (array_key_exists('reddit_odd_memes', $data)) {
                $configValues['reddit_odd_memes'] = ['integer', (string) $data['reddit_odd_memes']];
            }
            if (array_key_exists('subreddits_memes', $data)) {
                $subreddits = array_values(array_unique(array_map('trim', $data['subreddits_memes'])));
                $configValues['subreddits_memes'] = ['text', implode(',', $subreddits)];
            }
            if (array_key_exists('autoban_del_period', $data)) {
                $configValues['autoban_del_period'] = ['integer', (string) $data['autoban_del_period']];
            }
            if (array_key_exists('autoban_punishment', $data)) {
                $configValues['autoban_punishment'] = ['string', (string) $data['autoban_punishment']];
            }
            if (array_key_exists('autoban_mute_days', $data)) {
                $configValues['autoban_mute_days'] = ['integer', (string) $data['autoban_mute_days']];
            }
            if (array_key_exists('send_voice_update', $data)) {
                $configValues['send_voice_update'] = ['boolean', $data['send_voice_update'] ? 'true' : 'false'];
            }
            if (array_key_exists('welcome_message_active', $data)) {
                $configValues['welcome_message_active'] = ['boolean', $data['welcome_message_active'] ? 'true' : 'false'];
            }
            if (array_key_exists('welcome_channel_id', $data)) {
                $configValues['welcome_channel_id'] = ['string', $data['welcome_channel_id'] ?: null];
            }
            if (array_key_exists('welcome_message', $data)) {
                $configValues['welcome_message'] = ['text', ! empty($data['welcome_message']) ? (string) $data['welcome_message'] : null];
            }
            if (array_key_exists('trivia_categories', $data)) {
                $configValues['trivia_categories'] = ['text', json_encode(array_values($data['trivia_categories']), JSON_THROW_ON_ERROR)];
            }
            if (array_key_exists('twitch_broadcasters', $data)) {
                $configValues['twitch_broadcasters'] = ['text', json_encode($broadcasterIds ?? [], JSON_THROW_ON_ERROR)];
                $configValues['twitch_broadcaster_channels'] = ['text', json_encode($broadcasterChannels ?? [], JSON_THROW_ON_ERROR)];
            }
            if (array_key_exists('twitch_channel_id', $data)) {
                $configValues['twitch_channel_id'] = ['string', $data['twitch_channel_id'] ?: null];
            }
            if (array_key_exists('twitch_notification_message', $data)) {
                $configValues['twitch_notification_message'] = ['text', (string) ($data['twitch_notification_message'] ?? '')];
            }
            if (array_key_exists('twitch_mention_role_id', $data)) {
                $configValues['twitch_mention_role_id'] = ['string', $data['twitch_mention_role_id'] ?: null];
            }
            if (array_key_exists('court_channel_id', $data)) {
                $configValues['court_channel_id'] = ['string', $data['court_channel_id'] ?: null];
            }
            if (array_key_exists('court_vote_hours', $data)) {
                $configValues['court_vote_hours'] = ['integer', (string) $data['court_vote_hours']];
            }
            if (array_key_exists('music_enabled', $data)) {
                $configValues['music_enabled'] = ['boolean', $data['music_enabled'] ? 'true' : 'false'];
            }
            if (array_key_exists('music_sources', $data)) {
                $configValues['music_sources'] = ['text', json_encode(array_values($data['music_sources']), JSON_THROW_ON_ERROR)];
            }

            $updated = DB::transaction(function () use ($serverId, $data, $configValues, $userId): int {
                $updated = Server::updateActiveBy($serverId, $userId);

                if ($updated > 0) {
                    if ($configValues !== []) {
                        ServerConfig::upsertForServer($serverId, $configValues, $userId);
                    }

                    if (array_key_exists('admin_channels', $data)) {
                        AdminChannel::syncForServer($serverId, $data['admin_channels'], $userId);
                    }
                    if (array_key_exists('forbidden_channels', $data)) {
                        ForbiddenChannel::syncForServer($serverId, $data['forbidden_channels'], $userId);
                    }
                    if (array_key_exists('birthday_channels', $data)) {
                        BirthdayChannel::syncForServer($serverId, $data['birthday_channels'], $userId);
                    }
                }

                return $updated;
            });
            if (! $updated) {
                return response()->json(['message' => 'Could not save configuration for this server.'], 404);
            }

            $twitchSyncError = null;
            if (array_key_exists('twitch_broadcasters', $data)) {
                try {
                    $broadcasterIds = [];
                    foreach (ServerConfig::query()->where('config_code', 'twitch_broadcasters')->get() as $broadcasterConfig) {
                        $ids = json_decode((string) ($broadcasterConfig->long_value ?? $broadcasterConfig->value ?? '[]'), true);
                        if (is_array($ids)) {
                            $broadcasterIds = array_merge($broadcasterIds, array_filter($ids, 'is_string'));
                        }
                    }
                    app(TwitchEventSub::class)->syncStreamOnlineSubscriptions(array_values(array_unique($broadcasterIds)));
                } catch (Throwable $error) {
                    $twitchSyncError = $error->getMessage();
                    Log::error('Could not synchronize Twitch EventSub subscriptions.', ['server_id' => $serverId, 'message' => $error->getMessage()]);
                }
            }

            $key = 'dbike-bot-srv-cfg:'.$serverId;
            Redis::connection('bot_cache')->del($key);
            if (array_key_exists('locale', $data)) {
                Redis::connection('bot_cache')->publish('discord-bot:server-locale-updated', $serverId);
            }

            return response()->json(['ok' => true, 'twitch_sync_error' => $twitchSyncError]);
        } catch (ValidationException $error) {
            throw $error;
        } catch (Throwable $error) {
            Log::error('Could not save server configuration.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not save server configuration.'], 500);
        }
    }

    public function resetTriviaAnswers(Request $request, string $serverId, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guilds, $error] = $this->verifiedGuilds($request, $dashboardGuilds);
        if ($error) {
            return $error;
        }
        if (! collect($guilds)->contains('id', $serverId)) {
            return response()->json(['message' => 'You no longer have permission to manage this server.'], 403);
        }

        try {
            $identity = $request->attributes->get('dashboard.session')['identity'];
            $deletedAnswers = TriviaMember::resetForServer($serverId);
            $botId = (string) config('services.discord.bot_id');

            if ($botId === '' || $botId === '0') {
                Log::warning('Trivia answers were reset but the leaderboard cache could not be cleared because the Discord bot ID is missing.', [
                    'server_id' => $serverId,
                    'deleted_answers' => $deletedAnswers,
                ]);
            } else {
                try {
                    Redis::connection('bot_cache')->del('discord-bot:trivia-rank:v1:'.$botId.':'.$serverId);
                } catch (Throwable $cacheError) {
                    Log::warning('Trivia answers were reset but the leaderboard cache could not be cleared.', [
                        'server_id' => $serverId,
                        'message' => $cacheError->getMessage(),
                    ]);
                }
            }

            Log::info('Trivia answers reset from dashboard.', [
                'server_id' => $serverId,
                'discord_user_id' => (string) $identity['id'],
                'deleted_answers' => $deletedAnswers,
            ]);

            return response()->json(['ok' => true, 'deleted_answers' => $deletedAnswers]);
        } catch (Throwable $error) {
            Log::error('Could not reset trivia answers.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not reset trivia answers.'], 500);
        }
    }

    private function verifiedGuilds(Request $request, DashboardGuilds $dashboardGuilds): array
    {
        try {
            $session = $request->attributes->get('dashboard.session');
            $guilds = $dashboardGuilds->configuredForUser(
                (string) $session['identity']['id'],
                (string) $session['access_token']
            );

            return [$guilds, null];
        } catch (DiscordRateLimitException $error) {
            Log::warning('Discord rate limited a server permission check.', ['retry_after' => $error->retryAfter]);

            return [[], response()->json([
                'message' => 'Discord is temporarily rate limiting requests. Please try again shortly.',
                'retry_after' => $error->retryAfter,
            ], 429)->header('Retry-After', (string) $error->retryAfter)];
        } catch (DiscordUnauthorizedException $error) {
            return [[], response()->json(['message' => 'Discord session expired. Sign in again.'], 401)];
        } catch (Throwable $error) {
            Log::warning('Could not verify Discord server permissions.', ['message' => $error->getMessage()]);

            return [[], response()->json(['message' => 'Could not verify your Discord permissions.'], 502)];
        }
    }
}
