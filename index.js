const {
    Client,
    GatewayIntentBits,
    SlashCommandBuilder,
    REST,
    Routes,
    PermissionsBitField,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    MessageFlags
} = require('discord.js');
const fs = require('fs');

const TOKEN = process.env.TOKEN || process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID || '';

if (!TOKEN || !CLIENT_ID) {
    console.error('Missing TOKEN or CLIENT_ID in Railway environment variables.');
    process.exit(1);
}

const DEFAULT_AUTO_REPLIES = {
    'where do i apply for mod': 'Mod applications are handled through Appy! Keep an eye on the announcements channel for when they open.',
    'where do u apply for staff': 'Staff applications are done using Appy. Watch the announcements channel for the latest updates!',
    'when do apps come': 'Applications open periodically via Appy whenever the server needs more staff. Stay tuned!',
    'when are apps opening': 'Staff apps open when announced! We use Appy to process all applications.',
    'how to get mod': 'Be active, helpful, follow the rules, and apply through Appy when mod applications are open.',
    'how to get beta': 'Beta tester spots are announced in the server. Keep an eye on announcements and apply via Appy if open!',
    'how to apply': 'You can apply for staff or roles whenever applications are open using Appy.',
    'are apps open': 'Check the announcements channel to see if Appy applications are currently open!',
    'can i be mod': 'Being helpful and active is the best start! When apps open, apply through Appy.',
    'can i be staff': 'We do not hand out staff roles manually—apply through Appy when applications open.',
    'hello': 'Hey there! Welcome to the server 👋',
    'hi': 'Hi! How is it going?',
    'hey': 'Hey! Hope you are having a great day!',
    'good morning': 'Good morning! ☀️',
    'good night': 'Good night! Sleep well 🌙',
    'gn': 'Good night! 🌙',
    'gm': 'Good morning! ☀️',
    'bye': 'See you later! 👋',
    'cya': 'Catch you later!',
    'brb': 'Alright, see you soon!',
    'ty': 'You are welcome!',
    'thanks': 'No problem at all!',
    'thank you': 'Anytime! 😊',
    'np': 'All good!',
    'lol': 'Haha 😂',
    'lmao': 'Too funny 😂',
    'bruh': 'Bruh moment.',
    'oof': 'Big oof.',
    'gg': 'GG! Well played!',
    'wp': 'Well played!',
    'gl': 'Good luck!',
    'hf': 'Have fun!',
    'glhf': 'Good luck and have fun!',
    'f': 'F in the chat.',
    'pog': 'POG!',
    'w': 'Big W!',
    'l': 'Tough L.',
    'based': 'Very based.',
    'no way': 'Way!',
    'fr': 'For real!',
    'real': 'So real.',
    'cap': 'No cap?',
    'gibbon': 'Ooh ooh ah ah! 🐒',
    'monkey': 'Gibbon approves 🐒',
    'banana': 'Did someone say banana? 🍌',
    'help': 'Need help? Check the server rules or ask a staff member!',
    'rules': 'Make sure to read the rules channel so everyone has a good time.',
    'who made you': 'I am Gibbon, your friendly Discord bot!',
    'how are you': 'Doing great! Ready to help out.',
    'whats up': 'Not much, just hanging out in the trees!',
    'what is up': 'Not much, just chilling!',
    'bored': 'Try some gambling commands like /coinflip, /slots, or /blackjack!',
    'rich': 'Flexing those coins, huh?',
    'broke': 'Time to win it back with /coinflip or /dice!',
    'coinflip': 'Feeling lucky? Try /coinflip!',
    'slots': 'Spin to win with /slots!',
    'jackpot': 'May the jackpot odds be with you!',
    'afk': 'Going away? Use /afk with a reason so people know!',
    'ping': 'Pong! 🏓',
    'lag': 'Hopefully Discord clears up soon!',
    'nice': 'Nice! 👍',
    'cool': 'Super cool!',
    'awesome': 'Glad you think so!',
    'welcome': 'Welcome to the server! Enjoy your stay!',
    'wb': 'Welcome back!',
    'sorry': 'No worries!',
    'my bad': 'All good, happens to everyone.',
    'idk': 'Same here tbh.',
    'nvm': 'Never mind then!',
    'wait': 'Holding on!',
    'soon': 'Soon™!',
    'lets go': 'Let’s goooo! 🚀',
    'go': 'Go go go!',
    'ready': 'Born ready!',
    'win': 'A win is a win!',
    'lose': 'Better luck next time!',
    'update': 'Stay tuned to announcements for upcoming updates!',
    'event': 'Keep an eye on announcements for the next event!',
    'giveaway': 'Watch the giveaway/announcements channel so you do not miss out!',
    'ticket': 'If you need private staff help, open a ticket in the ticket channel.',
    'report': 'Please report rule-breakers using a ticket or notifying staff.',
    'invite': 'Ask a moderator if you need the server invite link.',
    'server': 'This server is awesome with you here!',
    'nitro': 'Nitro perks are always sweet!'
};

const DB_FILE = './gibbon_db.json';
let db = {
    balances: {},
    afk: {},           // { userId: { reason, originalNick, pings: [{ authorId, authorTag, url, content }] } }
    autoReplies: { ...DEFAULT_AUTO_REPLIES },
    memberTimers: {}   // { guildId: { channelId, messageId, targetCount, announcementMessage, done } }
};

if (fs.existsSync(DB_FILE)) {
    try {
        const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
        db = { ...db, ...parsed };
        if (!db.balances || typeof db.balances !== 'object') db.balances = {};
        if (!db.afk || typeof db.afk !== 'object') db.afk = {};
        if (!db.autoReplies || typeof db.autoReplies !== 'object') {
            db.autoReplies = { ...DEFAULT_AUTO_REPLIES };
        }
        if (!db.memberTimers || typeof db.memberTimers !== 'object') db.memberTimers = {};
    } catch (err) {
        console.error('Failed to read gibbon_db.json, using fresh DB:', err.message);
    }
}

function saveDB() {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function getBalance(userId) {
    if (typeof db.balances[userId] !== 'number') db.balances[userId] = 1000;
    return db.balances[userId];
}

function addBalance(userId, amount) {
    db.balances[userId] = getBalance(userId) + amount;
    saveDB();
}

function isAdmin(member) {
    return Boolean(member && member.permissions.has(PermissionsBitField.Flags.Administrator));
}

const PUBLIC_COMMANDS = new Set([
    'message',
    'afk',
    'balance',
    'transfer',
    'coinflip',
    'dice',
    'slots',
    'roulette',
    'blackjack',
    'highlow',
    'crash',
    'scratch',
    'horserace',
    'wheel'
]);

const commands = [
    new SlashCommandBuilder()
        .setName('message')
        .setDescription('Make Gibbon send a message')
        .addStringOption(o => o.setName('text').setDescription('Message to send').setRequired(true)),
    new SlashCommandBuilder()
        .setName('afk')
        .setDescription('Set yourself as AFK with a reason')
        .addStringOption(o => o.setName('reason').setDescription('Why are you AFK?').setRequired(false)),
    new SlashCommandBuilder()
        .setName('member-timer-announcement')
        .setDescription('Admin only: Send an announcement once the server hits a member goal')
        .addIntegerOption(o => o.setName('members').setDescription('Target member count').setRequired(true).setMinValue(1))
        .addStringOption(o => o.setName('message').setDescription('Announcement message (only sent when goal is reached)').setRequired(true))
        .addChannelOption(o => o.setName('channel').setDescription('Channel for the timer and announcement').setRequired(false)),
    new SlashCommandBuilder()
        .setName('autoreply-edit')
        .setDescription('Admin only: Edit any existing auto-reply')
        .addIntegerOption(o =>
            o.setName('page')
                .setDescription('Page number (25 replies per page)')
                .setMinValue(1)
        ),
    new SlashCommandBuilder()
        .setName('autoreply-add')
        .setDescription('Admin only: Add a new auto-reply')
        .addStringOption(o => o.setName('trigger').setDescription('Word or phrase that triggers the reply').setRequired(true))
        .addStringOption(o => o.setName('reply').setDescription('Bot response').setRequired(true)),
    new SlashCommandBuilder()
        .setName('coins')
        .setDescription('Admin only: Add or remove coins from a user')
        .addUserOption(o => o.setName('user').setDescription('Target user').setRequired(true))
        .addIntegerOption(o => o.setName('amount').setDescription('Amount').setRequired(true)),
    new SlashCommandBuilder()
        .setName('balance')
        .setDescription('Check your balance or someone else’s')
        .addUserOption(o => o.setName('user').setDescription('Target user')),
    new SlashCommandBuilder()
        .setName('transfer')
        .setDescription('Send coins to another user')
        .addUserOption(o => o.setName('user').setDescription('Recipient').setRequired(true))
        .addIntegerOption(o => o.setName('amount').setDescription('Amount').setRequired(true)),
    new SlashCommandBuilder()
        .setName('coinflip')
        .setDescription('Heads or tails (2x)')
        .addIntegerOption(o => o.setName('bet').setDescription('Bet amount').setRequired(true))
        .addStringOption(o => o.setName('side').setDescription('Heads or tails').setRequired(true)
            .addChoices({ name: 'Heads', value: 'heads' }, { name: 'Tails', value: 'tails' })),
    new SlashCommandBuilder()
        .setName('dice')
        .setDescription('Roll the dice, >4 wins (2x)')
        .addIntegerOption(o => o.setName('bet').setDescription('Bet amount').setRequired(true)),
    new SlashCommandBuilder()
        .setName('slots')
        .setDescription('Gibbon slot machine')
        .addIntegerOption(o => o.setName('bet').setDescription('Bet amount').setRequired(true)),
    new SlashCommandBuilder()
        .setName('roulette')
        .setDescription('Roulette: red, black, or green')
        .addIntegerOption(o => o.setName('bet').setDescription('Bet amount').setRequired(true))
        .addStringOption(o => o.setName('color').setDescription('Color').setRequired(true)
            .addChoices({ name: 'Red', value: 'red' }, { name: 'Black', value: 'black' }, { name: 'Green', value: 'green' })),
    new SlashCommandBuilder()
        .setName('blackjack')
        .setDescription('Simplified blackjack vs the house')
        .addIntegerOption(o => o.setName('bet').setDescription('Bet amount').setRequired(true)),
    new SlashCommandBuilder()
        .setName('highlow')
        .setDescription('Higher or lower than 50?')
        .addIntegerOption(o => o.setName('bet').setDescription('Bet amount').setRequired(true))
        .addStringOption(o => o.setName('choice').setDescription('Choice').setRequired(true)
            .addChoices({ name: 'Higher', value: 'higher' }, { name: 'Lower', value: 'lower' })),
    new SlashCommandBuilder()
        .setName('crash')
        .setDescription('Cash out before the rocket crashes')
        .addIntegerOption(o => o.setName('bet').setDescription('Bet amount').setRequired(true))
        .addNumberOption(o => o.setName('multiplier').setDescription('Target multiplier').setRequired(true)),
    new SlashCommandBuilder()
        .setName('scratch')
        .setDescription('Instant scratch-off ticket')
        .addIntegerOption(o => o.setName('bet').setDescription('Bet amount').setRequired(true)),
    new SlashCommandBuilder()
        .setName('horserace')
        .setDescription('Bet on a horse race')
        .addIntegerOption(o => o.setName('bet').setDescription('Bet amount').setRequired(true))
        .addIntegerOption(o => o.setName('horse').setDescription('Horse 1 to 4').setRequired(true).setMinValue(1).setMaxValue(4)),
    new SlashCommandBuilder()
        .setName('wheel')
        .setDescription('Spin the multiplier wheel')
        .addIntegerOption(o => o.setName('bet').setDescription('Bet amount').setRequired(true)),
].map(c => c.toJSON());

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

client.once('clientReady', async () => {
    console.log(`Gibbon logged in as ${client.user.tag}`);
    try {
        const rest = new REST({ version: '10' }).setToken(TOKEN);
        if (GUILD_ID) {
            await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
            console.log('Guild slash commands registered.');
        } else {
            await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
            console.log('Global slash commands registered.');
        }
    } catch (e) {
        console.error('Failed to register commands:', e.message);
    }
});

// === MEMBER TIMER ANNOUNCEMENT UPDATER ===
async function updateMemberTimer(guild) {
    const timer = db.memberTimers[guild.id];
    if (!timer || timer.done) return;

    const current = guild.memberCount;
    const remaining = timer.targetCount - current;

    const ch = guild.channels.cache.get(timer.channelId) ||
        await guild.channels.fetch(timer.channelId).catch(() => null);
    if (!ch || !ch.isTextBased()) return;

    if (remaining <= 0) {
        timer.done = true;
        saveDB();
        const msg = await ch.messages.fetch(timer.messageId).catch(() => null);
        if (msg) {
            await msg.edit('members until announcement: 0').catch(() => {});
        }
        await ch.send(timer.announcementMessage).catch(e => console.error('Timer send error:', e.message));
        return;
    }

    const msg = await ch.messages.fetch(timer.messageId).catch(() => null);
    if (msg) {
        await msg.edit(`members until announcement: ${remaining}`).catch(() => {});
    }
}

client.on('guildMemberAdd', (member) => {
    updateMemberTimer(member.guild).catch(() => {});
});

client.on('guildMemberRemove', (member) => {
    updateMemberTimer(member.guild).catch(() => {});
});

// === MESSAGES: AFK & AUTO-REPLIES ===
client.on('messageCreate', async (message) => {
    if (message.author.bot || !message.guild) return;

    // 1. If the author is returning from AFK
    if (db.afk[message.author.id]) {
        const afkData = db.afk[message.author.id];
        delete db.afk[message.author.id];
        saveDB();

        // Restore nickname (remove [AFK] prefix)
        if (message.member && message.member.manageable) {
            await message.member.setNickname(afkData.originalNick || null).catch(() => {});
        }

        const pings = Array.isArray(afkData.pings) ? afkData.pings : [];
        if (pings.length === 0) {
            await message.reply(`welcome back ${message.author}`).catch(() => {});
        } else {
            // Send one message + blue rocket button per person who pinged them
            for (const ping of pings) {
                const row = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setLabel('go to the message?')
                        .setEmoji('🚀')
                        .setStyle(ButtonStyle.Link)
                        .setURL(ping.url)
                );
                await message.channel.send({
                    content: `welcome back ${message.author}, <@${ping.authorId}> texted you while you were afk.`,
                    components: [row]
                }).catch(() => {});
            }
        }
    }

    // 2. If someone mentions/pings an AFK user
    if (message.mentions.users.size > 0) {
        for (const mentioned of message.mentions.users.values()) {
            if (mentioned.id === message.author.id) continue;
            const afkData = db.afk[mentioned.id];
            if (!afkData) continue;

            if (!Array.isArray(afkData.pings)) afkData.pings = [];
            afkData.pings.push({
                authorId: message.author.id,
                authorTag: message.author.username,
                url: message.url
            });
            saveDB();

            await message.reply(
                `${mentioned} is afk right now because: ${afkData.reason} he will get a message when he comes back`
            ).catch(() => {});
        }
    }

    // 3. Auto-replies
    const lower = message.content.toLowerCase().trim();
    if (!lower) return;

    for (const [trigger, replyText] of Object.entries(db.autoReplies)) {
        const t = trigger.toLowerCase();
        if (lower === t || lower.includes(t)) {
            await message.channel.send(replyText).catch(() => {});
            break;
        }
    }
});

// === INTERACTIONS ===
client.on('interactionCreate', async (interaction) => {
    const eph = { flags: MessageFlags.Ephemeral };

    try {
        // Select menu for /autoreply-edit
        if (interaction.isStringSelectMenu() && interaction.customId === 'ar_edit_select') {
            if (!isAdmin(interaction.member)) {
                return interaction.reply({ content: 'Administrator permission required.', ...eph });
            }
            const trigger = interaction.values[0];
            const currentReply = db.autoReplies[trigger] || '';

            const modal = new ModalBuilder()
                .setCustomId(`ar_edit_modal:${encodeURIComponent(trigger)}`)
                .setTitle('Edit Auto-Reply');

            const replyInput = new TextInputBuilder()
                .setCustomId('ar_reply')
                .setLabel(`Reply for: ${trigger.slice(0, 30)}`)
                .setStyle(TextInputStyle.Paragraph)
                .setValue(currentReply.slice(0, 1000))
                .setRequired(true);

            modal.addComponents(new ActionRowBuilder().addComponents(replyInput));
            return interaction.showModal(modal);
        }

        // Modal submit for /autoreply-edit
        if (interaction.isModalSubmit() && interaction.customId.startsWith('ar_edit_modal:')) {
            if (!isAdmin(interaction.member)) {
                return interaction.reply({ content: 'Administrator permission required.', ...eph });
            }
            const trigger = decodeURIComponent(interaction.customId.slice('ar_edit_modal:'.length));
            const newReply = interaction.fields.getTextInputValue('ar_reply').trim();
            db.autoReplies[trigger] = newReply;
            saveDB();
            return interaction.reply({ content: `Updated auto-reply for **"${trigger}"**.`, ...eph });
        }

        if (!interaction.isChatInputCommand()) return;
        const { commandName, options, user, member, guild, channel } = interaction;

        // Permission check: Admins can use everything; non-admins only PUBLIC_COMMANDS
        if (!PUBLIC_COMMANDS.has(commandName) && !isAdmin(member)) {
            return interaction.reply({
                content: 'You need the **Administrator** permission to use this command.',
                ...eph
            });
        }

        if (commandName === 'message') {
            const text = options.getString('text');
            await interaction.reply({ content: 'Message sent!', ...eph });
            return channel.send(text);
        }

        if (commandName === 'afk') {
            const reason = options.getString('reason') || 'No reason provided';
            const originalNick = member?.nickname || null;

            db.afk[user.id] = {
                reason,
                originalNick,
                pings: []
            };
            saveDB();

            if (member && member.manageable) {
                const currentName = member.displayName || user.username;
                if (!currentName.startsWith('[AFK]')) {
                    const newNick = `[AFK] ${currentName}`.slice(0, 32);
                    await member.setNickname(newNick).catch(() => {});
                }
            }

            return interaction.reply(`${user} is now AFK: **${reason}**`);
        }

        if (commandName === 'member-timer-announcement') {
            const targetCount = options.getInteger('members');
            const announcementMessage = options.getString('message');
            const targetChannel = options.getChannel('channel') || channel;

            if (!targetChannel.isTextBased()) {
                return interaction.reply({ content: 'Please select a text channel.', ...eph });
            }

            const remaining = targetCount - guild.memberCount;
            if (remaining <= 0) {
                await interaction.reply({ content: `Goal already reached (${guild.memberCount}/${targetCount})! Sending announcement now.`, ...eph });
                return targetChannel.send(announcementMessage);
            }

            // ONLY sends the public counter, NEVER the announcement message yet
            const timerMsg = await targetChannel.send(`members until announcement: ${remaining}`);

            db.memberTimers[guild.id] = {
                channelId: targetChannel.id,
                messageId: timerMsg.id,
                targetCount,
                announcementMessage,
                done: false
            };
            saveDB();

            return interaction.reply({
                content: `Timer started in ${targetChannel} for **${targetCount}** members (currently ${remaining} away). Your announcement will only be sent when the goal is reached.`,
                ...eph
            });
        }

        if (commandName === 'autoreply-edit') {
            const keys = Object.keys(db.autoReplies);
            if (!keys.length) {
                return interaction.reply({ content: 'No auto-replies configured.', ...eph });
            }
            const page = options.getInteger('page') || 1;
            const start = (page - 1) * 25;
            const slice = keys.slice(start, start + 25);
            if (!slice.length) {
                const maxPage = Math.ceil(keys.length / 25);
                return interaction.reply({ content: `Page not found. Available pages: 1 to ${maxPage}.`, ...eph });
            }

            const menu = new StringSelectMenuBuilder()
                .setCustomId('ar_edit_select')
                .setPlaceholder(`Select an auto-reply to edit (Page ${page}/${Math.ceil(keys.length / 25)})`)
                .addOptions(
                    slice.map(k => ({
                        label: k.slice(0, 100),
                        description: db.autoReplies[k].slice(0, 100),
                        value: k
                    }))
                );

            return interaction.reply({
                content: `Total auto-replies: **${keys.length}**. Choose one to edit:`,
                components: [new ActionRowBuilder().addComponents(menu)],
                ...eph
            });
        }

        if (commandName === 'autoreply-add') {
            const trigger = options.getString('trigger').toLowerCase().trim();
            const reply = options.getString('reply').trim();
            db.autoReplies[trigger] = reply;
            saveDB();
            return interaction.reply({ content: `Added auto-reply for **"${trigger}"**.`, ...eph });
        }

        if (commandName === 'coins') {
            const target = options.getUser('user');
            const amount = options.getInteger('amount');
            addBalance(target.id, amount);
            return interaction.reply(`${target}’s balance is now **${getBalance(target.id)}**.`);
        }

        if (commandName === 'balance') {
            const target = options.getUser('user') || user;
            return interaction.reply(`${target}’s balance is **${getBalance(target.id)}** coins.`);
        }

        if (commandName === 'transfer') {
            const target = options.getUser('user');
            const amount = options.getInteger('amount');
            if (amount <= 0 || getBalance(user.id) < amount) {
                return interaction.reply({ content: 'Invalid amount or insufficient balance.', ...eph });
            }
            addBalance(user.id, -amount);
            addBalance(target.id, amount);
            return interaction.reply(`${user} sent **${amount}** coins to ${target}.`);
        }

        const gambling = [
            'coinflip', 'dice', 'slots', 'roulette', 'blackjack',
            'highlow', 'crash', 'scratch', 'horserace', 'wheel'
        ];

        if (gambling.includes(commandName)) {
            const bet = options.getInteger('bet');
            if (bet <= 0 || getBalance(user.id) < bet) {
                return interaction.reply({ content: 'Invalid bet or insufficient balance.', ...eph });
            }

            let delta = 0;
            let text = '';

            if (commandName === 'coinflip') {
                const r = Math.random() < 0.5 ? 'heads' : 'tails';
                delta = options.getString('side') === r ? bet : -bet;
                text = `Landed on **${r}**.`;
            } else if (commandName === 'dice') {
                const r = Math.floor(Math.random() * 6) + 1;
                delta = r >= 5 ? bet : -bet;
                text = `Rolled **${r}**.`;
            } else if (commandName === 'slots') {
                const em = ['🦍', '🍌', '💎', '🍒'];
                const s = [0, 1, 2].map(() => em[Math.floor(Math.random() * em.length)]);
                delta = (s[0] === s[1] && s[1] === s[2]) ? bet * 4 : (s[0] === s[1] || s[1] === s[2] || s[0] === s[2]) ? bet : -bet;
                text = `[ ${s.join(' | ')} ]`;
            } else if (commandName === 'roulette') {
                const n = Math.floor(Math.random() * 37);
                const c = n === 0 ? 'green' : (n % 2 === 0 ? 'red' : 'black');
                delta = options.getString('color') === c ? (c === 'green' ? bet * 13 : bet) : -bet;
                text = `${n} (${c}).`;
            } else if (commandName === 'blackjack') {
                const p = Math.floor(Math.random() * 10) + 12;
                const d = Math.floor(Math.random() * 10) + 12;
                delta = (p <= 21 && (d > 21 || p > d)) ? bet : (p === d ? 0 : -bet);
                text = `You ${p} vs House ${d}.`;
            } else if (commandName === 'highlow') {
                const n = Math.floor(Math.random() * 100) + 1;
                const ok = (options.getString('choice') === 'higher' && n > 50) || (options.getString('choice') === 'lower' && n <= 50);
                delta = ok ? bet : -bet;
                text = `Number: **${n}**.`;
            } else if (commandName === 'crash') {
                const t = options.getNumber('multiplier');
                const cp = +(1 + Math.random() * 4).toFixed(2);
                delta = t <= cp ? Math.floor(bet * (t - 1)) : -bet;
                text = `Crashed at **${cp}x**.`;
            } else if (commandName === 'scratch') {
                const r = Math.random();
                delta = r > 0.85 ? bet * 2 : r > 0.5 ? Math.floor(bet * 0.5) : -bet;
                text = 'Scratch card revealed.';
            } else if (commandName === 'horserace') {
                const w = Math.floor(Math.random() * 4) + 1;
                delta = options.getInteger('horse') === w ? bet * 3 : -bet;
                text = `Horse #${w} won.`;
            } else if (commandName === 'wheel') {
                const m = [0, 0, 0.5, 1, 1.5, 2, 3][Math.floor(Math.random() * 7)];
                delta = Math.floor(bet * m) - bet;
                text = `Wheel landed on **${m}x**.`;
            }

            addBalance(user.id, delta);
            return interaction.reply(`${text} Change: **${delta >= 0 ? '+' : ''}${delta}** (Balance: **${getBalance(user.id)}**)`);
        }
    } catch (err) {
        console.error('Interaction error:', err);
    }
});

client.on('error', (e) => console.error('Client error:', e.message));
process.on('unhandledRejection', (e) => console.error('Unhandled rejection:', e));

client.login(TOKEN);
