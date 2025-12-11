require("dotenv").config();

const { Client, GatewayIntentBits, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, Events } = require("discord.js");

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

const RADICAL = "ForgeShop";

// Canal onde contas serão geradas
const CANAL_GERACAO_ID = "1448442056312750271";

// Canal onde bot envia os dados reivindicados (só admins)
const CANAL_REGISTRO_ID = "1448447859396706495";

// Armazena contas temporariamente
const contasGeradas = new Map();

// Tempo máximo para reivindicação (4 horas em ms)
const FOUR_HOURS = 4 * 60 * 60 * 1000;

// Função para gerar códigos aleatórios
function gerarCodigo(tamanho) {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let codigo = '';
    for (let i = 0; i < tamanho; i++) {
        codigo += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return codigo;
}

client.on("ready", () => {
    console.log(`Bot iniciado como ${client.user.tag}`);
});

// Comando de gerar conta
client.on("messageCreate", async (message) => {
    if (message.author.bot) return;

    // Apenas no canal definido
    if (message.channel.id !== CANAL_GERACAO_ID) return;

    // Comando para gerar
    if (message.content === "!gerarconta") {
        const usuario = RADICAL + gerarCodigo(10);
        const senha = RADICAL + gerarCodigo(15);

        // Botão de reivindicar
        const button = new ButtonBuilder()
            .setCustomId("reivindicar")
            .setLabel("Reivindicar")
            .setStyle(ButtonStyle.Primary);

        const row = new ActionRowBuilder().addComponents(button);

        // Envia mensagem com botão
        const msg = await message.channel.send({
            content: `🔐 **Conta gerada:**\n👤 Usuário: \`${usuario}\`\n🔑 Senha: \`${senha}\``,
            components: [row]
        });

        // Salva a conta com timestamp
        contasGeradas.set(msg.id, { usuario, senha, reivindicada: false, geradaEm: Date.now() });
    }
});

// Evento de interação (botão e modal)
client.on(Events.InteractionCreate, async (interaction) => {
    try {
        // Botão de reivindicar
        if (interaction.isButton() && interaction.customId === "reivindicar") {
            const conta = contasGeradas.get(interaction.message.id);
            if (!conta) return interaction.reply({ content: "❌ Conta não encontrada.", ephemeral: true });

            // Checa validade de 4 horas
            if (Date.now() - conta.geradaEm > FOUR_HOURS) {
                return interaction.reply({ content: "⏰ Tempo de reivindicação expirou.", ephemeral: true });
            }

            if (conta.reivindicada) {
                return interaction.reply({ content: "⚠️ Conta já foi reivindicada.", ephemeral: true });
            }

            // Mostra modal
            const modal = new ModalBuilder()
                .setCustomId(`modal_${interaction.message.id}`)
                .setTitle("Reivindicar Conta");

            const inputRaca = new TextInputBuilder()
                .setCustomId("raca")
                .setLabel("Raça conseguida")
                .setStyle(TextInputStyle.Short)
                .setRequired(true);

            const inputUpada = new TextInputBuilder()
                .setCustomId("upada")
                .setLabel("Conta upada? (Sim/Não)")
                .setStyle(TextInputStyle.Short)
                .setRequired(true);

            const inputObs = new TextInputBuilder()
                .setCustomId("obs")
                .setLabel("Observações")
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(false);

            modal.addComponents(
                { type: 1, components: [inputRaca] },
                { type: 1, components: [inputUpada] },
                { type: 1, components: [inputObs] }
            );

            await interaction.showModal(modal);
        }

        // Modal submit
        if (interaction.isModalSubmit() && interaction.customId.startsWith("modal_")) {
            await interaction.deferReply({ ephemeral: true }); // evita "interação falhou"

            const msgId = interaction.customId.split("_")[1];
            const conta = contasGeradas.get(msgId);
            if (!conta) return interaction.editReply({ content: "❌ Conta não encontrada." });

            if (Date.now() - conta.geradaEm > FOUR_HOURS) {
                return interaction.editReply({ content: "⏰ Tempo de reivindicação expirou." });
            }

            if (conta.reivindicada) {
                return interaction.editReply({ content: "⚠️ Conta já foi reivindicada." });
            }

            // Atualiza informações com dados do admin
            const raca = interaction.fields.getTextInputValue("raca");
            const upada = interaction.fields.getTextInputValue("upada");
            const obs = interaction.fields.getTextInputValue("obs");

            conta.reivindicada = true;

            // Envia para canal de registro
            const canalRegistro = await client.channels.fetch(CANAL_REGISTRO_ID);
            canalRegistro.send(
                `📌 **Conta Reivindicada**\n👤 Usuário: \`${conta.usuario}\`\n🔑 Senha: \`${conta.senha}\`\n🧬 Raça: ${raca}\n⚡ Upada: ${upada}\n📝 Observações: ${obs}\n🛡️ Reivindicada por: ${interaction.user.tag}`
            );

            await interaction.editReply({ content: "✅ Conta reivindicada com sucesso!" });
        }
    } catch (err) {
        console.error(err);
        if (interaction.deferred || interaction.replied) {
            await interaction.editReply({ content: "❌ Ocorreu um erro ao processar." });
        } else {
            await interaction.reply({ content: "❌ Ocorreu um erro ao processar.", ephemeral: true });
        }
    }
});

// COLE SEU TOKEN NOVO AQUI
client.login(process.env.TOKEN);

