const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  REST,
  Routes,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} = require("discord.js");

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID; // opcional para registro instantáneo

const EMBED_COLOR = 0x38bdf8;
const PUBLIC_COMMANDS = new Set(["ping", "coinflip", "8ball", "userinfo", "afk", "message"]);

// Almacenamiento en memoria (se reinicia si reinicias el bot)
const warningsStore = new Map(); // `${guildId}:${userId}` -> array
const balances = new Map(); // `${guildId}:${userId}` -> number
const afkUsers = new Map(); // `${guildId}:${userId}` -> { reason, originalNick, pending: [{ authorId, url }] }
const memberTimers = new Map(); // guildId -> { target, channelId, message, statusMessageId, sent }

// Solo los 4 auto-replies que pediste (sin "thank you" y sin disparar por solo decir "beta")
const autoReplies = {
  staff_how: {
    label: "How to get mod / staff",
    title: "🛡️ Want to join the staff team?",
    body: "We use **Appy** for applications. Check the applications channel to see if apps are open right now.",
    regex: /\b(how to (get|join|become|apply for) (the )?(mod|moderator|staff|helper)|want to join (the )?staff)\b/i,
  },
  staff_apply_where: {
    label: "Where do I apply for mod/staff",
    title: "📄 Where to Apply for Staff",
    body: "All official staff and mod applications are handled through **Appy** in the applications channel.",
    regex: /\bwhere (do|can) (i|u|you) apply( for (mod|moderator|staff))?\b/i,
  },
  apps_when: {
    label: "When do apps come",
    title: "🕒 When do applications open?",
    body: "Applications open when the team needs new staff. Keep an eye on announcements for the next **Appy** form.",
    regex: /\bwhen (do|will|are) (the )?(apps|applications) (come|open|drop|out)\b/i,
  },
  beta_how: {
    label: "How to get beta",
    title: "🎮 How to Get Beta Access",
    body: "Watch announcements for beta sign-ups and testing waves. Saying just 'beta' won't trigger this reply.",
    regex: /\b(how (to|do i|can i) (get|join|play) (the )?beta|when (does|is) (the )?beta (come|out|release))\b/i,
  },
};

function isAdmin(interaction) {
  return interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ?? false;
}

function getBalance(guildId, userId) {
  const key = `${guildId}:${userId}`;
  if (!balances.has(key)) balances.set(key, 100);
  return balances.get(key);
}

function addWarning(guildId, userId, reason, moderatorId) {
  const key = `${guildId}:${userId}`;
  const current = warningsStore.get(key) || [];
  const record = {
    id: current.length + 1,
    reason,
    moderatorId,
    createdAt: new Date().toISOString(),
  };
  const updated = [...current, record];
  warningsStore.set(key, updated);
  return updated.length;
}

const commands = [
  // --- Públicos (todos los pueden usar) ---
  new SlashCommandBuilder().setName("ping").setDescription("Check bot latency"),
  new SlashCommandBuilder()
    .setName("coinflip")
    .setDescription("Gambling: flip a coin for coins")
    .addIntegerOption((o) =>
      o.setName("bet").setDescription("Amount to bet").setRequired(false).setMinValue(1)
    )
    .addStringOption((o) =>
      o
        .setName("side")
        .setDescription("Heads or Tails")
        .setRequired(false)
        .addChoices(
          { name: "Heads", value: "heads" },
          { name: "Tails", value: "tails" }
        )
    ),
  new SlashCommandBuilder()
    .setName("8ball")
    .setDescription("Ask the Magic 8-Ball")
    .addStringOption((o) =>
      o.setName("question").setDescription("Your question").setRequired(true)
    ),
  new SlashCommandBuilder()
    .setName("userinfo")
    .setDescription("Show info and balance of a user")
    .addUserOption((o) => o.setName("user").setDescription("Target user")),
  new SlashCommandBuilder()
    .setName("message")
    .setDescription("Send a message through the bot")
    .addStringOption((o) =>
      o.setName("text").setDescription("Message text").setRequired(true).setMaxLength(1500)
    ),
  new SlashCommandBuilder()
    .setName("afk")
    .setDescription("Set your AFK status")
    .addStringOption((o) =>
      o.setName("reason").setDescription("Why are you AFK?").setMaxLength(200)
    ),

  // --- Solo Administrador ---
  new SlashCommandBuilder()
    .setName("warn")
    .setDescription("Warn a member (Zaphire style)")
    .addUserOption((o) =>
      o.setName("member").setDescription("Member to warn").setRequired(true)
    )
    .addStringOption((o) =>
      o.setName("reason").setDescription("Reason").setRequired(true).setMaxLength(500)
    ),
  new SlashCommandBuilder()
    .setName("autoreply")
    .setDescription("Edit any of the 4 auto-replies")
    .addStringOption((o) =>
      o
        .setName("key")
        .setDescription("Which auto-reply to edit")
        .setRequired(true)
        .addChoices(
          { name: "staff_how (How to get mod)", value: "staff_how" },
          { name: "staff_apply_where (Where to apply)", value: "staff_apply_where" },
          { name: "apps_when (When do apps come)", value: "apps_when" },
          { name: "beta_how (How to get beta)", value: "beta_how" }
        )
    )
    .addStringOption((o) =>
      o.setName("title").setDescription("New embed title").setRequired(true).setMaxLength(120)
    )
    .addStringOption((o) =>
      o.setName("body").setDescription("New embed body").setRequired(true).setMaxLength(1000)
    ),
  new SlashCommandBuilder()
    .setName("member")
    .setDescription("Member timer announcement")
    .addSubcommand((s) =>
      s
        .setName("timer")
        .setDescription("Send a message ONLY when the server reaches a member count")
        .addIntegerOption((o) =>
          o.setName("members").setDescription("Target member count").setRequired(true).setMinValue(1)
        )
        .addChannelOption((o) =>
          o.setName("channel").setDescription("Announcement channel").setRequired(true)
        )
        .addStringOption((o) =>
          o.setName("message").setDescription("Message to send when reached").setRequired(true).setMaxLength(1500)
        )
    )
    .addSubcommand((s) =>
      s.setName("clear").setDescription("Cancel the active member timer")
    ),
].map((c) => c.toJSON());

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
});

async function updateMemberTimer(guild) {
  if (!guild) return;
  const timer = memberTimers.get(guild.id);
  if (!timer || timer.sent) return;

  const current = guild.memberCount ?? 0;
  const remaining = Math.max(0, timer.target - current);

  const channel =
    guild.channels.cache.get(timer.channelId) ||
    (await guild.channels.fetch(timer.channelId).catch(() => null));
  if (!channel || !channel.isTextBased()) return;

  if (current >= timer.target) {
    // Recién aquí se envía el mensaje final (y no antes)
    await channel.send({ content: timer.message });
    timer.sent = true;
    memberTimers.set(guild.id, timer);
    return;
  }

  // Mientras no llegamos, solo se edita el mensaje público con la cuenta regresiva
  const statusText = `members until announcement: ${remaining}`;
  if (timer.statusMessageId) {
    const msg = await channel.messages.fetch(timer.statusMessageId).catch(() => null);
    if (msg) {
      await msg.edit({ content: statusText }).catch(() => {});
      return;
    }
  }
  const sentMsg = await channel.send({ content: statusText }).catch(() => null);
  if (sentMsg) {
    timer.statusMessageId = sentMsg.id;
    memberTimers.set(guild.id, timer);
  }
}

client.once("ready", async () => {
  console.log(`Logged in as ${client.user.tag}`);
  if (!TOKEN || !CLIENT_ID) return;

  const rest = new REST({ version: "10" }).setToken(TOKEN);
  const route = GUILD_ID
    ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
    : Routes.applicationCommands(CLIENT_ID);
  await rest.put(route, { body: commands });
  console.log("Slash commands synced.");
});

client.on("guildMemberAdd", async (member) => {
  await updateMemberTimer(member.guild).catch(() => {});
});

client.on("guildMemberRemove", async (member) => {
  await updateMemberTimer(member.guild).catch(() => {});
});

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  // Bloqueo de permisos: no-admins solo pueden usar PUBLIC_COMMANDS
  if (!PUBLIC_COMMANDS.has(interaction.commandName) && !isAdmin(interaction)) {
    await interaction.reply({
      content: "❌ You need the **Administrator** permission to use this command.",
      ephemeral: true,
    });
    return;
  }

  const { commandName } = interaction;

  if (commandName === "ping") {
    await interaction.reply(`Pong! ${Math.round(client.ws.ping)}ms`);
    return;
  }

  if (commandName === "coinflip") {
    const result = Math.random() < 0.5 ? "heads" : "tails";
    const bet = interaction.options.getInteger("bet");
    const side = interaction.options.getString("side");
    if (!bet || !side) {
      await interaction.reply(`🪙 The coin landed on **${result}**.`);
      return;
    }
    const key = `${interaction.guildId}:${interaction.user.id}`;
    const bal = getBalance(interaction.guildId, interaction.user.id);
    if (bet > bal) {
      await interaction.reply({ content: `❌ Not enough coins (Balance: ${bal}).`, ephemeral: true });
      return;
    }
    const won = side === result;
    const nextBal = won ? bal + bet : bal - bet;
    balances.set(key, nextBal);
    await interaction.reply(
      `🪙 It landed on **${result}**! You ${won ? "won" : "lost"} **${bet}** coins. New balance: **${nextBal}**.`
    );
    return;
  }

  if (commandName === "8ball") {
    const answers = ["Yes.", "No.", "Maybe.", "Ask again later.", "Definitely."];
    const question = interaction.options.getString("question", true);
    const answer = answers[Math.floor(Math.random() * answers.length)];
    await interaction.reply(`🎱 **${question}**\n${answer}`);
    return;
  }

  if (commandName === "userinfo") {
    const user = interaction.options.getUser("user") || interaction.user;
    const bal = getBalance(interaction.guildId, user.id);
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle("Member Info")
      .addFields(
        { name: "User", value: `${user.tag}`, inline: true },
        { name: "Balance", value: `🪙 ${bal}`, inline: true }
      );
    await interaction.reply({ embeds: [embed] });
    return;
  }

  if (commandName === "message") {
    const text = interaction.options.getString("text", true);
    await interaction.reply({ content: "✅ Sent!", ephemeral: true });
    await interaction.channel.send({
      content: text,
      allowedMentions: { parse: isAdmin(interaction) ? ["users", "roles", "everyone"] : ["users"] },
    });
    return;
  }

  if (commandName === "afk") {
    const reason = interaction.options.getString("reason") || "No reason provided";
    const key = `${interaction.guildId}:${interaction.user.id}`;
    const member = interaction.member;
    const originalNick = member?.nickname ?? interaction.user.username;

    afkUsers.set(key, {
      reason,
      originalNick,
      pending: [],
    });

    if (member?.manageable && !originalNick.startsWith("[AFK] ")) {
      await member.setNickname(`[AFK] ${originalNick}`.slice(0, 32)).catch(() => {});
    }

    await interaction.reply({
      content: `<@${interaction.user.id}> is now AFK: ${reason}`,
    });
    return;
  }

  if (commandName === "warn") {
    const target = interaction.options.getUser("member", true);
    const reason = interaction.options.getString("reason", true).trim();
    if (target.bot || target.id === interaction.user.id) {
      await interaction.reply({ content: "❌ Invalid member.", ephemeral: true });
      return;
    }
    const total = addWarning(interaction.guildId, target.id, reason, interaction.user.id);
    const embed = new EmbedBuilder()
      .setColor(0xf59e0b)
      .setTitle("⚠️ Warning Issued")
      .addFields(
        { name: "User", value: `<@${target.id}>`, inline: true },
        { name: "Moderator", value: `<@${interaction.user.id}>`, inline: true },
        { name: "Total Warnings", value: `${total}`, inline: true },
        { name: "Reason", value: reason }
      )
      .setTimestamp();
    await interaction.reply({ embeds: [embed] });
    return;
  }

  if (commandName === "autoreply") {
    const key = interaction.options.getString("key", true);
    const title = interaction.options.getString("title", true).trim();
    const body = interaction.options.getString("body", true).trim();
    if (!autoReplies[key]) {
      await interaction.reply({ content: "❌ Unknown auto-reply key.", ephemeral: true });
      return;
    }
    autoReplies[key].title = title;
    autoReplies[key].body = body;
    await interaction.reply({ content: `✅ Updated auto-reply \`${key}\`.`, ephemeral: true });
    return;
  }

  if (commandName === "member") {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;
    if (!guild) return;

    if (sub === "clear") {
      memberTimers.delete(guild.id);
      await interaction.reply({ content: "🗑️ Member timer cleared.", ephemeral: true });
      return;
    }

    if (sub === "timer") {
      const target = interaction.options.getInteger("members", true);
      const channel = interaction.options.getChannel("channel", true);
      const message = interaction.options.getString("message", true).trim();

      if (!channel.isTextBased()) {
        await interaction.reply({ content: "❌ Select a text channel.", ephemeral: true });
        return;
      }

      const current = guild.memberCount ?? 0;
      if (current >= target) {
        await interaction.reply({
          content: `❌ Choose a member count higher than the current **${current}**.`,
          ephemeral: true,
        });
        return;
      }

      const remaining = target - current;
      const statusMsg = await channel.send({
        content: `members until announcement: ${remaining}`,
      });

      memberTimers.set(guild.id, {
        target,
        channelId: channel.id,
        message,
        statusMessageId: statusMsg.id,
        sent: false,
      });

      await interaction.reply({
        content: `✅ Timer set in <#${channel.id}> for **${target}** members. Your announcement message was **NOT** sent yet.`,
        ephemeral: true,
      });
    }
  }
});

client.on("messageCreate", async (message) => {
  if (message.author.bot || !message.guild) return;

  // 1) Si el autor estaba AFK, darle la bienvenida y mostrar botones 🚀
  const selfKey = `${message.guild.id}:${message.author.id}`;
  if (afkUsers.has(selfKey)) {
    const afk = afkUsers.get(selfKey);
    afkUsers.delete(selfKey);

    if (message.member?.manageable && afk.originalNick) {
      await message.member.setNickname(afk.originalNick.replace(/^\[AFK\]\s*/, "")).catch(() => {});
    }

    if (!afk.pending.length) {
      await message.reply(`welcome back <@${message.author.id}>`);
    } else {
      await message.reply(`welcome back <@${message.author.id}>`);
      for (const item of afk.pending) {
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setStyle(ButtonStyle.Link)
            .setLabel("go to the message?")
            .setEmoji("🚀")
            .setURL(item.url)
        );
        await message.channel.send({
          content: `<@${message.author.id}>, <@${item.authorId}> texted you while you were afk.`,
          components: [row],
        });
      }
    }
  }

  // 2) Si menciona o responde a alguien AFK
  const targets = new Set(message.mentions.users.keys());
  if (message.reference?.messageId) {
    try {
      const ref = await message.fetchReference();
      targets.add(ref.author.id);
    } catch {
      // ignorar si no se puede leer
    }
  }

  for (const userId of targets) {
    if (userId === message.author.id) continue;
    const afk = afkUsers.get(`${message.guild.id}:${userId}`);
    if (!afk) continue;

    afk.pending.push({
      authorId: message.author.id,
      url: message.url,
    });

    await message.reply(
      `<@${userId}> is afk right now because: ${afk.reason} he will get a message when he comes back`
    );
  }

  // 3) Solo los 4 auto-replies definidos
  const match = Object.values(autoReplies).find((r) => r.regex.test(message.content));
  if (match) {
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle(match.title)
      .setDescription(match.body);
    await message.reply({ embeds: [embed], allowedMentions: { repliedUser: false } });
  }
});

client.login(TOKEN);
