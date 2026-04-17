import { REST, Routes } from 'discord.js';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

let config;
try {
  config = JSON.parse(readFileSync(join(__dirname, 'config.json'), 'utf-8'));
} catch {
  console.error('Crie config.json a partir de config.example.json');
  process.exit(1);
}

const commands = [
  {
    name: 'puxar',
    description: 'Comando puxar (dg)',
    options: [
      { type: 1, name: 'dg', description: 'Abrir formulário para configurar e publicar uma DG' }
    ]
  },
  {
    name: 'roletar',
    description: 'Girar a roleta e tentar ganhar um prêmio'
  },
  {
    name: 'roletaver',
    description: 'Ver todos os itens da roleta'
  },
  {
    name: 'pontos',
    description: 'Ver seus pontos ou de outro usuário',
    options: [
      { name: 'usuario', type: 6, description: 'Usuário (opcional)', required: false }
    ]
  },
  {
    name: 'help',
    description: 'Lista dos comandos do bot'
  }
].map(c => ({ ...c, name: c.name, description: c.description, options: c.options || [] }));

const rest = new REST({ version: '10' }).setToken(config.token);

(async () => {
  try {
    console.log('Registrando comandos...');
    await rest.put(
      Routes.applicationCommands(config.clientId),
      { body: commands }
    );
    console.log('Comandos registrados.');
  } catch (e) {
    console.error(e);
  }
})();
