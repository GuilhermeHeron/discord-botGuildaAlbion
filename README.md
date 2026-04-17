# Bot Guilda - Discord (JS + JSON)

Bot em Node.js com Discord.js 14 e banco de dados local em JSON.

## Configuração

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Crie o arquivo `config.json` (copie de `config.example.json`):
   - **token**: token do seu bot no Discord Developer Portal
   - **clientId**: ID da aplicação (Application ID) do bot

   No Discord Developer Portal, em **Bot**, ative o intent **Message Content** para os comandos com prefixo `adm!` funcionarem.

3. Registre os comandos slash no Discord (rode uma vez):
   ```bash
   npm run deploy
   ```

4. Inicie o bot:
   ```bash
   npm start
   ```

## Comandos (slash)

| Comando | Descrição |
|--------|-----------|
| `/puxar dg <valor>` | Comando puxar (lógica em breve) |
| `/roletar` | Girar a roleta e ganhar um prêmio |
| `/roletaver` | Ver todos os itens da roleta |
| `/pontos [usuario]` | Ver seus pontos ou de outro usuário |

## Comandos de admin (prefixo `adm!`)

| Comando | Descrição |
|--------|-----------|
| `adm!givepts @usuario <quantidade>` | Dar pontos a um usuário |
| `adm!addroleta <nome do item>` | Adicionar item à roleta |

## Dados (JSON)

- `data/database.json`: usuários (pontos) e itens da roleta.
- Admins: quem tem permissão **Administrador** no servidor pode usar `adm!givepts` e `adm!addroleta`.

Quando você explicar o **puxar dg**, dá para implementar a lógica completa no comando `/puxar`.
