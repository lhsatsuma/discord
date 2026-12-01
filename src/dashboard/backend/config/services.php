<?php

return [

    'discord' => [
        'client_id' => env('DISCORD_CLIENT_ID'),
        'client_secret' => env('DISCORD_CLIENT_SECRET'),
        'redirect' => env('DISCORD_REDIRECT_URI', env('FRONTEND_ORIGIN', 'http://localhost:5173').'/auth/callback'),
        'frontend' => env('FRONTEND_ORIGIN', 'http://localhost:5173'),
        'bot_id' => env('DISCORD_BOT_ID', '0'),
        'bot_token' => env('DISCORD_BOT_TOKEN'),
        'ca_bundle' => env('DISCORD_CA_BUNDLE'),
        'superadmin_id' => env('DISCORD_SUPERADMIN_ID', ''),
        'bot_invite_url' => env('DISCORD_BOT_INVITE_URL', ''),
        'support_invite_url' => env('DISCORD_SUPPORT_INVITE_URL', ''),
    ],
    'twitch' => [
        'eventsub_secret' => env('TWITCH_EVENTSUB_SECRET', ''),
        'client_id' => env('TWITCH_CLIENT_ID', ''),
        'client_secret' => env('TWITCH_CLIENT_SECRET', ''),
        'eventsub_callback' => env('TWITCH_EVENTSUB_CALLBACK', ''),
        'ca_bundle' => env('TWITCH_CA_BUNDLE', env('DISCORD_CA_BUNDLE')),
    ],
    'bot_app_path' => env('BOT_APP_PATH', dirname(base_path(), 2).DIRECTORY_SEPARATOR.'app'),
    'bot_log_dir' => env('BOT_LOG_DIR', 'logs'),

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
