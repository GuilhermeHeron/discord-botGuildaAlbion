import {
  Client,
  Events,
  GatewayIntentBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Partials,
  AttachmentBuilder
} from 'discord.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import {
  getPontos,
  addPontos,
  getRoleta,
  addItemRoleta,
  getDgPost,
  saveDgPost,
  deleteDgPost,
  getDgPostsByCreator
} from './database.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

let config;
try {
  config = JSON.parse(readFileSync(join(__dirname, 'config.json'), 'utf-8'));
} catch {
  console.error('Crie config.json a partir de config.example.json e coloque token e clientId');
  process.exit(1);
}

const PREFIX_ADM = 'adm!';

/** Canal onde só são permitidos comandos slash; mensagens normais são apagadas. */
const CANAL_SO_COMANDOS = '1479712768515903548';

/** Cargo dado automaticamente a quem entra no servidor. */
const CARGO_AUTO_ENTRADA = '1479693814733213776';

const ROLE_EMOJIS = {
  '🛡️': 'TANK',
  '💚': 'HEAL',
  '💀': 'SC',
  '🔮': 'DPS MANA',
  '🟣': 'DPS MANA',
  '⚔️': 'DPS 1',
  '🪓': 'DPS 2'
};
const EMOJI_BY_ROLE = {
  'TANK': '🛡️',
  'HEAL': '💚',
  'SC': '💀',
  'DPS MANA': '🔮',
  'DPS 1': '⚔️',
  'DPS 2': '🪓'
};

/** Retorna a lista de cargos conforme a quantidade de participantes (4, 5 ou 6). */
function getRolesForParticipantes(n) {
  const num = parseInt(n, 10);
  if (num <= 4) return ['TANK', 'HEAL', 'SC', 'DPS MANA'];
  if (num === 5) return ['TANK', 'HEAL', 'SC', 'DPS MANA', 'DPS 1'];
  return ['TANK', 'HEAL', 'SC', 'DPS MANA', 'DPS 1', 'DPS 2'];
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions
  ],
  partials: [Partials.Message, Partials.Reaction, Partials.Channel]
});

function isAdmin(member) {
  return member?.permissions?.has('Administrator') ?? false;
}

client.once(Events.ClientReady, (c) => {
  console.log(`Bot ligado como ${c.user.tag}`);
});

// Cargo automático ao entrar no servidor
client.on(Events.GuildMemberAdd, async (member) => {
  await member.roles.add(CARGO_AUTO_ENTRADA).catch((err) => {
    console.error('Erro ao dar cargo de entrada:', err.message);
  });
});

function buildDgContent(data, guild) {
  const { tier, local, fee, callLink, creatorId, roles, roleList } = data;
  const creator = creatorId ? guild.members.cache.get(creatorId) : null;
  const creatorName = creator?.displayName ?? creator?.user?.tag ?? 'Desconhecido';
  const list = roleList || getRolesForParticipantes(data.participantes || 4);

  const roleLines = list.map(r => {
    const emoji = EMOJI_BY_ROLE[r];
    const userId = roles[r];
    return `${emoji} **${r}:** ${userId ? `<@${userId}>` : '-'}`;
  }).join('\n');

  return [
    `🏰 **Tier:** ${tier} **FEE:** ${fee}`,
    `**Call:** ${callLink}`,
    '',
    'Reaja ao emoji para sair do ping 🚪',
    '',
    roleLines,
    '',
    `*Criado por ${creatorName}*`
  ].join('\n');
}

client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isModalSubmit()) {
    if (interaction.customId !== 'dg_config_modal') return;
    const tier = interaction.fields.getTextInputValue('dg_tier').trim();
    const local = interaction.fields.getTextInputValue('dg_local').trim();
    const fee = interaction.fields.getTextInputValue('dg_fee').trim();
    const participantesInput = interaction.fields.getTextInputValue('dg_participantes').trim();
    const callLink = interaction.fields.getTextInputValue('dg_call').trim();
    const urlValida = /^https?:\/\/.+/.test(callLink);
    if (!urlValida) {
      return interaction.reply({
        content: '❌ **Link da call inválido.** Use uma URL que comece com `https://` (ex: https://discord.gg/sualink).',
        ephemeral: true
      });
    }

    const numParticipantes = parseInt(participantesInput, 10);
    if (![4, 5, 6].includes(numParticipantes)) {
      return interaction.reply({
        content: '❌ **Quantidade de participantes inválida.** Digite apenas **4**, **5** ou **6**.',
        ephemeral: true
      });
    }
    const roleList = getRolesForParticipantes(numParticipantes);

    const roleName = config.roleNamePing || '❪🏆❱ Membro';
    const role = interaction.guild.roles.cache.find(r => r.name === roleName);
    const mention = role ? `${role}` : '@❪🏆❱ Membro ';

    const roles = {};
    roleList.forEach(r => { roles[r] = null; });
    const initialData = { tier, local, fee, callLink, participantes: String(numParticipantes), roleList, creatorId: interaction.user.id, roles, channelId: interaction.channelId, guildId: interaction.guildId };

    // Apagar DG anterior do mesmo usuário (só pode ter uma ativa por pessoa)
    const postsAntigos = getDgPostsByCreator(interaction.user.id);
    for (const { messageId, channelId } of postsAntigos) {
      const canal = interaction.client.channels.cache.get(channelId);
      if (canal) await canal.messages.delete(messageId).catch(() => {});
      deleteDgPost(messageId);
    }

    const content = buildDgContent(initialData, interaction.guild);
    const rowApagar = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('dg_apagar_ping').setLabel('Apagar ping').setStyle(ButtonStyle.Danger)
    );
    const rowCall = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Entrar na chamada de voz').setStyle(ButtonStyle.Link).setURL(callLink)
    );

    await interaction.deferUpdate();

    const msg = await interaction.channel.send({
      content: `${mention}\n\n${content}`,
      components: [rowCall, rowApagar]
    });

    saveDgPost(msg.id, { ...initialData, messageId: msg.id });
    for (const r of roleList) {
      await msg.react(EMOJI_BY_ROLE[r]).catch(() => {});
    }
    await msg.react('🚪');
    return;
  }

  if (interaction.isButton()) {
    if (interaction.customId === 'dg_apagar_ping') {
      const post = getDgPost(interaction.message.id);
      if (!post) return interaction.reply({ content: 'Mensagem não encontrada.', ephemeral: true });
      const isCreator = post.creatorId === interaction.user.id;
      const canAdmin = interaction.member?.permissions?.has('Administrator');
      if (!isCreator && !canAdmin) return interaction.reply({ content: '❌ Apenas o criador ou um administrador pode apagar.', ephemeral: true });
      deleteDgPost(interaction.message.id);
      await interaction.message.delete().catch(() => {});
      return interaction.reply({ content: 'Ping apagado.', ephemeral: true }).catch(() => {});
    }
  }

  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  if (commandName === 'puxar') {
    if (interaction.options.getSubcommand() !== 'dg') return;
    const modal = new ModalBuilder()
      .setCustomId('dg_config_modal')
      .setTitle('Configurar DG')
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('dg_tier')
            .setLabel('Tier da DG *')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Ex: 8.1')
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('dg_local')
            .setLabel('Local de saída *')
            .setStyle(TextInputStyle.Short)
            .setValue('Morgana')
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('dg_fee')
            .setLabel('FEE *')
            .setStyle(TextInputStyle.Short)
            .setValue('Grátis')
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('dg_participantes')
            .setLabel('Quantidade de participantes (4 a 6) *')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('4, 5 ou 6')
            .setValue('4')
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('dg_call')
            .setLabel('Link da call *')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('https://...')
            .setRequired(true)
        )
      );
    await interaction.showModal(modal);
    return;
  }

  if (commandName === 'roletar') {
    const roleta = getRoleta();
    if (roleta.length === 0) {
      await interaction.reply({
        content: '❌ A roleta está vazia. Um administrador pode adicionar itens com `adm!addroleta <item>`.',
        ephemeral: true
      });
      return;
    }
    const idx = Math.floor(Math.random() * roleta.length);
    const premio = roleta[idx];
    await interaction.reply({
      content: `🎡 **Roleta**\n\n**${interaction.user.tag}** girou e ganhou: **${premio}**!`
    });
    return;
  }

  if (commandName === 'roletaver') {
    const roleta = getRoleta();
    if (roleta.length === 0) {
      await interaction.reply({
        content: '🎡 A roleta está vazia.',
        ephemeral: true
      });
      return;
    }
    const lista = roleta.map((item, i) => `${i + 1}. ${item}`).join('\n');
    await interaction.reply({
      content: `🎡 **Itens da roleta** (${roleta.length}):\n\n${lista}`,
      ephemeral: true
    });
    return;
  }

  if (commandName === 'pontos') {
    const alvo = interaction.options.getUser('usuario') ?? interaction.user;
    const pts = getPontos(alvo.id);
    await interaction.reply({
      content: `**${alvo.tag}** tem **${pts}** pontos.`,
      ephemeral: true
    });
    return;
  }

  if (commandName === 'help') {
    const texto = [
      '**Comandos (slash)**',
      '',
      '`/puxar dg` — Abre o formulário para configurar e publicar uma DG',
      '`/roletar` — Gira a roleta e tenta ganhar um prêmio',
      '`/roletaver` — Lista todos os itens da roleta',
      '`/pontos [usuário]` — Ver seus pontos ou de outro usuário',
      '',
      '**Comandos de administrador**',
      'Digite `adm!help` para ver os comandos exclusivos para **Administradores**.'
    ].join('\n');
    await interaction.reply({ content: texto, ephemeral: true });
    return;
  }
});

// No canal restrito: apagar qualquer mensagem que não seja do bot (só comandos slash permitidos)
client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot) return;
  if (message.channelId === CANAL_SO_COMANDOS) {
    await message.delete().catch(() => {});
    return;
  }
});

// Comandos de admin por prefixo adm!
client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !message.content.startsWith(PREFIX_ADM)) return;
  if (message.channelId === CANAL_SO_COMANDOS) return;

  const args = message.content.slice(PREFIX_ADM.length).trim().split(/\s+/);
  const cmd = args.shift()?.toLowerCase();

  if (!cmd) return;

  if (cmd === 'help') {
    const texto = [
      '**Comandos de administrador** (apenas **Administrator** pode usar)',
      '',
      '`adm!givepts @usuario <quantidade>` — Dar pontos a um usuário',
      '`adm!addroleta <item>` — Adicionar um item à roleta',
      '`adm!backup` — Fazer download do arquivo JSON do banco de dados',
      '',
      '*Estes comandos só funcionam para quem tem a permissão Administrator no servidor.*'
    ].join('\n');
    await message.reply(texto);
    return;
  }

  if (cmd === 'givepts') {
    if (!isAdmin(message.member)) {
      await message.reply('❌ Apenas administradores podem usar este comando.');
      return;
    }
    const usuario = message.mentions.users.first();
    const numArg = args.find(a => /^\d+$/.test(a));
    const quantidade = numArg ? parseInt(numArg, 10) : NaN;
    if (!usuario || isNaN(quantidade)) {
      await message.reply('❌ Uso: `adm!givepts @usuario <quantidade>`');
      return;
    }
    const novoTotal = addPontos(usuario.id, quantidade);
    await message.reply(`✅ **${quantidade}** pontos dados para **${usuario.tag}**. Total atual: **${novoTotal}**`);
    return;
  }

  if (cmd === 'addroleta') {
    if (!isAdmin(message.member)) {
      await message.reply('❌ Apenas administradores podem usar este comando.');
      return;
    }
    const item = message.content.slice(PREFIX_ADM.length).trim().slice('addroleta'.length).trim();
    if (!item) {
      await message.reply('❌ Uso: `adm!addroleta <nome do item>`');
      return;
    }
    addItemRoleta(item);
    await message.reply(`✅ Item **${item}** adicionado à roleta.`);
    return;
  }

  if (cmd === 'backup') {
    if (!isAdmin(message.member)) {
      await message.reply('❌ Apenas administradores podem usar este comando.');
      return;
    }
    const dbPath = join(__dirname, 'data', 'database.json');
    try {
      const attachment = new AttachmentBuilder(dbPath, { name: `database-backup-${Date.now()}.json` });
      await message.channel.send({ content: '📦 Backup do banco de dados:', files: [attachment] });
    } catch (err) {
      await message.reply('❌ Erro ao gerar backup: ' + (err.message || String(err)));
    }
    return;
  }
});

async function updateDgMessage(message, post) {
  if (!message.guild) return;
  const roleName = config.roleNamePing || '❪🏆❱ Membro';
  const role = message.guild.roles.cache.find(r => r.name === roleName);
  const mention = role ? `${role}` : '@❪🏆❱ Membro';
  const content = buildDgContent(post, message.guild);
  const rowApagar = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('dg_apagar_ping').setLabel('Apagar ping').setStyle(ButtonStyle.Danger)
  );
  const rowCall = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setLabel('Entrar na chamada de voz').setStyle(ButtonStyle.Link).setURL(post.callLink)
  );
  await message.edit({ content: `${mention}\n\n${content}`, components: [rowCall, rowApagar] }).catch(() => {});
}

client.on(Events.MessageReactionAdd, async (reaction, user) => {
  if (user.bot) return;
  const msg = reaction.message.partial ? await reaction.message.fetch() : reaction.message;
  const post = getDgPost(msg.id);
  if (!post) return;

  const emoji = reaction.emoji.name ?? reaction.emoji.toString();
  if (emoji === '🚪') {
    const list = post.roleList || getRolesForParticipantes(post.participantes || 4);
    for (const r of list) {
      if (post.roles[r] === user.id) {
        post.roles[r] = null;
        saveDgPost(msg.id, post);
        await updateDgMessage(msg, post);
        break;
      }
    }
    await reaction.users.remove(user.id).catch(() => {});
    return;
  }

  const role = ROLE_EMOJIS[emoji];
  if (!role) return;
  const list = post.roleList || getRolesForParticipantes(post.participantes || 4);
  if (!list.includes(role)) return;

  const jaTemOutroCargo = list.some(r => post.roles[r] === user.id);
  const cargoJaOcupado = post.roles[role] != null;

  if (jaTemOutroCargo) {
    await reaction.users.remove(user.id).catch(() => {});
    return;
  }
  if (cargoJaOcupado) {
    await reaction.users.remove(user.id).catch(() => {});
    return;
  }

  post.roles[role] = user.id;
  saveDgPost(msg.id, post);
  await updateDgMessage(msg, post);
});

client.on(Events.MessageReactionRemove, async (reaction, user) => {
  const msg = reaction.message.partial ? await reaction.message.fetch() : reaction.message;
  const post = getDgPost(msg.id);
  if (!post) return;

  const emoji = reaction.emoji.name ?? reaction.emoji.toString();
  const role = ROLE_EMOJIS[emoji];
  if (!role) return;
  const list = post.roleList || getRolesForParticipantes(post.participantes || 4);
  if (!list.includes(role)) return;
  if (post.roles[role] === user.id) {
    post.roles[role] = null;
    saveDgPost(msg.id, post);
    await updateDgMessage(msg, post);
  }
});

client.login(config.token);
