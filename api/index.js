
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { createClient } = require("@supabase/supabase-js");
const path = require("path");
const crypto = require("crypto");

require("dotenv").config();

// ==========================================
// 1. CONFIGURAÇÕES INICIAIS
// ==========================================

const app = express();

app.use(cors());
app.use(express.json());

// Disponibiliza os arquivos do site durante os testes locais
app.use(express.static(path.join(__dirname, "../public")));

// Verifica se as variáveis de ambiente existem
const variaveisObrigatorias = [
    "SUPABASE_URL",
    "SUPABASE_SECRET_KEY",
    "JWT_SECRET",
    "DEMO_USER",
    "DEMO_PASSWORD",
    "MERCADOPAGO_ACCESS_TOKEN",
    "MERCADOPAGO_WEBHOOK_SECRET"
];

for (const variavel of variaveisObrigatorias) {
    if (!process.env[variavel]) {
        throw new Error(`Variável ${variavel} não configurada no .env`);
    }
}

// Conexão com o Supabase
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY
);

// Prepara a senha de demonstração com hash em memória
const senhaDemoHash = bcrypt.hashSync(
    process.env.DEMO_PASSWORD,
    10
);

// ==========================================
// 2. ROTA INICIAL
// ==========================================

app.get("/", (req, res) => {
    res.json({
        mensagem: "Backend S Modas funcionando!"
    });
});

app.get("/api", (req, res) => {
    res.status(200).json({
        mensagem: "Backend S Modas funcionando!",
        status: "online"
    });
});

// ==========================================
// 3. LOGIN DE USUÁRIOS PELO SUPABASE
// ==========================================

app.post("/api/login", async (req, res) => {
    try {
        const { usuario, senha } = req.body;

        if (
            typeof usuario !== "string" ||
            typeof senha !== "string" ||
            !usuario.trim() ||
            !senha
        ) {
            return res.status(400).json({
                erro: "Informe usuário e senha."
            });
        }

        // Busca o usuário no Supabase
        const { data, error } = await supabase
            .from("usuarios")
            .select("id, usuario, senha_hash, perfil, ativo")
            .eq("usuario", usuario.trim())
            .maybeSingle();

        if (error) {
            throw error;
        }

        // Confere se o usuário existe e está ativo
        console.log("DIAGNÓSTICO DO LOGIN:", {
            usuarioEncontrado: !!data,
            ativo: data?.ativo,
            perfil: data?.perfil
        });

        if (!data || !data.ativo) {
            return res.status(401).json({
                erro: "Usuário ou senha incorretos."
            });
        }

        // Confere a senha
        const senhaCorreta = await bcrypt.compare(
            senha,
            data.senha_hash
        );
        
        console.log("Senha validada pelo bcrypt:", senhaCorreta);

        if (!senhaCorreta) {
            return res.status(401).json({
                erro: "Usuário ou senha incorretos."
            });
        }

        // Gera o token com o perfil do usuário
        const token = jwt.sign(
            {
                id: data.id,
                usuario: data.usuario,
                perfil: data.perfil
            },
            process.env.JWT_SECRET,
            { expiresIn: "2h" }
        );

        return res.status(200).json({
            mensagem: "Login realizado com sucesso!",
            token: token,
            usuario: data.usuario,
            perfil: data.perfil,
            validade: "2 horas"
        });

    } catch (error) {
        console.error("Erro no login:", error.message);

        return res.status(500).json({
            erro: "Não foi possível realizar o login."
        });
    }
});

// ==========================================
// 4. PROTEÇÃO DAS ROTAS
// ==========================================

function autenticar(req, res, next) {
    const autorizacao = req.headers.authorization;

    if (!autorizacao) {
        return res.status(401).json({
            erro: "Acesso negado. Faça login primeiro."
        });
    }

    const partes = autorizacao.split(" ");

    if (partes.length !== 2 || partes[0] !== "Bearer") {
        return res.status(401).json({
            erro: "Formato de token inválido."
        });
    }

    try {
        const dados = jwt.verify(
            partes[1],
            process.env.JWT_SECRET
        );

        req.usuario = dados.usuario;
        req.perfil = dados.perfil;
        req.usuarioId = dados.id;

        next();

    } catch (error) {
        return res.status(401).json({
            erro: "Token inválido ou expirado."
        });
    }
}

// ==========================================
// 5. PROTEÇÃO EXCLUSIVA DO ADMINISTRADOR
// ==========================================

function somenteAdmin(req, res, next) {
    if (req.perfil !== "admin") {
        return res.status(403).json({
            erro: "Acesso permitido somente ao administrador."
        });
    }

    next();
}

// ==========================================
// 6. PROTEÇÃO PARA ALTERAÇÕES DE VENDAS
// ==========================================

function somenteEquipe(req, res, next) {
    if (
        req.perfil !== "admin" &&
        req.perfil !== "funcionario"
    ) {
        return res.status(403).json({
            erro: "Somente a equipe pode realizar esta operação."
        });
    }

    next();
}

// ==========================================
// 7. GET - LISTAR TODAS AS VENDAS
// ==========================================

app.get("/api/vendas", autenticar, async (req, res) => {
    try {
        const { data, error } = await supabase
            .from("vendas")
            .select("*")
            .order("id", { ascending: false });

        if (error) throw error;

        res.status(200).json(data);

    } catch (error) {
        console.error("Erro ao listar vendas:", error.message);

        res.status(500).json({
            erro: "Não foi possível listar as vendas."
        });
    }
});

// ==========================================
// 8. POST - CADASTRAR UMA VENDA
// ==========================================

app.post("/api/vendas", autenticar, somenteEquipe, async (req, res) => {
    try {
        const {
            cliente,
            produto_id,
            quantidade,
            forma_pagamento
        } = req.body;

        if (
            typeof cliente !== "string" ||
            !cliente.trim()
        ) {
            return res.status(400).json({
                erro: "Informe o nome do cliente."
            });
        }

        if (
            !/^[1-9]\d*$/.test(String(produto_id))
        ) {
            return res.status(400).json({
                erro: "Selecione um produto válido."
            });
        }

        const quantidadeNumerica = Number(quantidade);

        if (
            !Number.isInteger(quantidadeNumerica) ||
            quantidadeNumerica <= 0
        ) {
            return res.status(400).json({
                erro: "Informe uma quantidade válida."
            });
        }

        if (
            typeof forma_pagamento !== "string" ||
            !forma_pagamento.trim()
        ) {
            return res.status(400).json({
                erro: "Informe a forma de pagamento."
            });
        }

        const { data, error } = await supabase.rpc(
            "registrar_venda",
            {
                p_cliente: cliente.trim(),
                p_produto_id: Number(produto_id),
                p_quantidade: quantidadeNumerica,
                p_forma_pagamento: forma_pagamento.trim()
            }
        );

        if (error) {
            console.error("Erro ao registrar venda:", error.message);

            return res.status(400).json({
                erro: error.message
            });
        }

        res.status(201).json({
            mensagem: "Venda cadastrada e estoque atualizado com sucesso!",
            venda: data
        });

    } catch (error) {
        console.error("Erro ao cadastrar venda:", error.message);

        res.status(500).json({
            erro: "Não foi possível cadastrar a venda."
        });
    }
});

// ==========================================
// 9. PUT - EDITAR OU CONCLUIR UMA VENDA
// ==========================================

app.put("/api/vendas/:id", autenticar, somenteEquipe, async (req, res) => {
    try {
        const id = req.params.id;

        if (!/^[1-9]\d*$/.test(id)) {
            return res.status(400).json({
                erro: "ID da venda inválido."
            });
        }

        const { cliente, produto, valor, concluida } = req.body;

        const atualizacao = {};

        if (cliente !== undefined) {
            if (typeof cliente !== "string" || !cliente.trim()) {
                return res.status(400).json({
                    erro: "O nome do cliente é inválido."
                });
            }

            atualizacao.cliente = cliente.trim();
        }

        if (produto !== undefined) {
            if (typeof produto !== "string" || !produto.trim()) {
                return res.status(400).json({
                    erro: "O nome do produto é inválido."
                });
            }

            atualizacao.produto = produto.trim();
        }

        if (valor !== undefined) {
            const numero = Number(valor);

            if (
                valor === null ||
                valor === "" ||
                !Number.isFinite(numero) ||
                numero < 0
            ) {
                return res.status(400).json({
                    erro: "O valor informado é inválido."
                });
            }

            atualizacao.valor = numero;
        }

        if (concluida !== undefined) {
            if (typeof concluida !== "boolean") {
                return res.status(400).json({
                    erro: "O campo concluida deve ser verdadeiro ou falso."
                });
            }

            atualizacao.concluida = concluida;
        }

        if (Object.keys(atualizacao).length === 0) {
            return res.status(400).json({
                erro: "Informe pelo menos um campo para atualizar."
            });
        }

        const { data, error } = await supabase
            .from("vendas")
            .update(atualizacao)
            .eq("id", id)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                erro: "Venda não encontrada."
            });
        }

        res.status(200).json({
            mensagem: "Venda atualizada com sucesso!",
            venda: data
        });

    } catch (error) {
        console.error("Erro ao atualizar venda:", error.message);

        res.status(500).json({
            erro: "Não foi possível atualizar a venda."
        });
    }
});

// ==========================================
// 10. DELETE - EXCLUIR UMA VENDA
// ==========================================

app.delete("/api/vendas/:id", autenticar, somenteEquipe, async (req, res) => {
    console.log("ROTA DELETE ACIONADA - ID:", req.params.id);
    try {
        const id = req.params.id;

        if (!/^[1-9]\d*$/.test(id)) {
            return res.status(400).json({
                erro: "ID da venda inválido."
            });
        }

        console.log("CHAMANDO FUNÇÃO excluir_venda:", id);

        const { data, error } = await supabase.rpc(
            "excluir_venda",
            {
                p_venda_id: Number(id)
            }
        );

        console.log("RETORNO RPC:", { data, error });

        if (error) {
            console.error("Erro ao excluir venda:", error.message);

            return res.status(400).json({
                erro: error.message
            });
        }

        console.log("RESULTADO DA EXCLUSÃO:", data);

        res.status(200).json({
            mensagem: "Venda excluída e estoque atualizado com sucesso!",
            venda: data
        });

    } catch (error) {
        console.error("Erro ao excluir venda:", error.message);

        res.status(500).json({
            erro: "Não foi possível excluir a venda."
        });
    }
});

// ==========================================
// 11. LOJA VIRTUAL - LISTAR PRODUTOS PUBLICOS
// ==========================================

app.get("/api/loja/produtos", async (req, res) => {
    try {
        const { data, error } = await supabase
            .from("produtos")
            .select("id, codigo, nome, categoria, tamanho, cor, preco_venda, estoque")
            .eq("ativo", true)
            .gt("estoque", 0)
            .order("nome", { ascending: true });

        if (error) {
            throw error;
        }

        res.json(data);

    } catch (erro) {
        console.log("Erro ao carregar produtos da loja:", erro.message);

        res.status(500).json({
            erro: "Não foi possível carregar os produtos."
        });
    }
});

// ==========================================
 // 12. CONSULTAR PRODUTOS DO ESTOQUE
 // ==========================================

app.get("/api/produtos", autenticar, async (req, res) => {
    try {
        const { data, error } = await supabase
            .from("produtos")
            .select("*")
            .order("nome", { ascending: true });

        if (error) {
            throw error;
        }

        res.status(200).json(data);

    } catch (error) {
        console.error("Erro ao consultar produtos:", error.message);

        res.status(500).json({
            erro: "Não foi possível consultar os produtos."
        });
    }
});

// ==========================================
// 13. CADASTRAR PRODUTO NO ESTOQUE
// ==========================================

app.post("/api/produtos", autenticar, somenteEquipe, async (req, res) => {
    try {
        const {
            codigo,
            nome,
            categoria,
            tamanho,
            cor,
            preco_custo,
            preco_venda,
            estoque,
            estoque_minimo
        } = req.body;

        // Validar campos obrigatórios
        if (!codigo || !nome || !categoria || preco_venda === undefined) {
            return res.status(400).json({
                erro: "Preencha código, nome, categoria e preço de venda."
            });
        }

        // Validar valores numéricos
        const custo = Number(preco_custo ?? 0);
        const venda = Number(preco_venda);
        const quantidade = Number(estoque ?? 0);
        const minimo = Number(estoque_minimo ?? 0);

        if (
            !Number.isFinite(custo) || custo < 0 ||
            !Number.isFinite(venda) || venda < 0 ||
            !Number.isInteger(quantidade) || quantidade < 0 ||
            !Number.isInteger(minimo) || minimo < 0
        ) {
            return res.status(400).json({
                erro: "Informe valores válidos para preços e estoque."
            });
        }

        // Inserir produto no Supabase
        const { data, error } = await supabase
            .from("produtos")
            .insert([{
                codigo: codigo.trim(),
                nome: nome.trim(),
                categoria: categoria.trim(),
                tamanho: tamanho || null,
                cor: cor || null,
                preco_custo: custo,
                preco_venda: venda,
                estoque: quantidade,
                estoque_minimo: minimo
            }])
            .select()
            .single();

        if (error) {
            if (error.code === "23505") {
                return res.status(409).json({
                    erro: "Já existe um produto com esse código."
                });
            }

            throw error;
        }

        res.status(201).json({
            mensagem: "Produto cadastrado com sucesso!",
            produto: data
        });

    } catch (error) {
        console.error("Erro ao cadastrar produto:", error.message);

        res.status(500).json({
            erro: "Não foi possível cadastrar o produto."
        });
    }
});

// ==========================================
// 14. EDITAR PRODUTO DO ESTOQUE
// ==========================================

app.put("/api/produtos/:id", autenticar, somenteEquipe, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                erro: "ID do produto inválido."
            });
        }

        const {
            codigo,
            nome,
            categoria,
            tamanho,
            cor,
            preco_custo,
            preco_venda,
            estoque,
            estoque_minimo
        } = req.body;

        if (!codigo || !nome || !categoria || preco_venda === undefined) {
            return res.status(400).json({
                erro: "Preencha código, nome, categoria e preço de venda."
            });
        }

        const custo = Number(preco_custo ?? 0);
        const venda = Number(preco_venda);
        const quantidade = Number(estoque ?? 0);
        const minimo = Number(estoque_minimo ?? 0);

        if (
            !Number.isFinite(custo) || custo < 0 ||
            !Number.isFinite(venda) || venda < 0 ||
            !Number.isInteger(quantidade) || quantidade < 0 ||
            !Number.isInteger(minimo) || minimo < 0
        ) {
            return res.status(400).json({
                erro: "Informe valores válidos para preços e estoque."
            });
        }

        const { data, error } = await supabase
            .from("produtos")
            .update({
                codigo: codigo.trim(),
                nome: nome.trim(),
                categoria: categoria.trim(),
                tamanho: tamanho || null,
                cor: cor || null,
                preco_custo: custo,
                preco_venda: venda,
                estoque: quantidade,
                estoque_minimo: minimo
            })
            .eq("id", id)
            .select()
            .single();

        if (error) {
            if (error.code === "23505") {
                return res.status(409).json({
                    erro: "Já existe outro produto com esse código."
                });
            }

            if (error.code === "PGRST116") {
                return res.status(404).json({
                    erro: "Produto não encontrado."
                });
            }

            throw error;
        }

        res.status(200).json({
            mensagem: "Produto atualizado com sucesso!",
            produto: data
        });

    } catch (error) {
        console.error("Erro ao editar produto:", error.message);

        res.status(500).json({
            erro: "Não foi possível editar o produto."
        });
    }
});

// ==========================================
// 15. CONSULTAR ALERTAS DE ESTOQUE
// ==========================================

app.get("/api/produtos/alertas/estoque", autenticar, async (req, res) => {
    try {
        const { data, error } = await supabase
            .from("produtos")
            .select("id, codigo, nome, estoque, estoque_minimo")
            .eq("ativo", true)
            .order("nome", { ascending: true });

        if (error) {
            throw error;
        }

        const alertas = data
            .filter(produto =>
                Number(produto.estoque) <= Number(produto.estoque_minimo)
            )
            .map(produto => ({
                ...produto,
                situacao: Number(produto.estoque) === 0
                    ? "SEM ESTOQUE"
                    : "ESTOQUE BAIXO"
            }));

        res.status(200).json({
            total: alertas.length,
            alertas
        });

    } catch (error) {
        console.error("Erro ao consultar alertas:", error.message);

        res.status(500).json({
            erro: "Não foi possível consultar os alertas de estoque."
        });
    }
});

 // ==========================================
// 16. DESATIVAR PRODUTO DO ESTOQUE
// ==========================================

app.put("/api/produtos/:id/desativar", autenticar, somenteEquipe, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                erro: "ID do produto inválido."
            });
        }

        const { data, error } = await supabase
            .from("produtos")
            .update({ ativo: false })
            .eq("id", id)
            .eq("ativo", true)
            .select("id, codigo, nome, ativo")
            .single();

        if (error) {
            if (error.code === "PGRST116") {
                return res.status(404).json({
                    erro: "Produto não encontrado ou já desativado."
                });
            }

            throw error;
        }

        res.status(200).json({
            mensagem: "Produto desativado com sucesso!",
            produto: data
        });

    } catch (error) {
        console.error("Erro ao desativar produto:", error.message);

        res.status(500).json({
            erro: "Não foi possível desativar o produto."
        });
    }
});

// ==========================================
// 17. CRIAR PEDIDO E PAGAMENTO MERCADO PAGO
// ==========================================

app.post("/api/loja/pedidos", async (req, res) => {
    try {
        const {
            nome,
            email,
            telefone,
            endereco,
            numero,
            complemento,
            bairro,
            cidade,
            estado,
            cep,
            forma_pagamento,
            itens
        } = req.body;

        // Validar dados do cliente
        if (!["pix", "cartao"].includes(forma_pagamento)) {
            return res.status(400).json({
                erro: "Selecione uma forma de pagamento válida."
            });
        }

        if (
            typeof nome !== "string" ||
            !nome.trim() ||
            typeof email !== "string" ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            !Array.isArray(itens) ||
            itens.length === 0 ||
            itens.length > 20
        ) {
            return res.status(400).json({
                erro: "Confira os dados do cliente e os produtos."
            });
        }

        // Agrupar produtos repetidos
        const quantidades = new Map();

        for (const item of itens) {
            const id = Number(item.produto_id);
            const quantidade = Number(item.quantidade);

            if (
                !Number.isInteger(id) ||
                id <= 0 ||
                !Number.isInteger(quantidade) ||
                quantidade <= 0 ||
                quantidade > 20
            ) {
                return res.status(400).json({
                    erro: "Produto ou quantidade inválida."
                });
            }

            quantidades.set(
                id,
                (quantidades.get(id) || 0) + quantidade
            );
        }

        const ids = [...quantidades.keys()];

        // Consultar produtos diretamente no banco
        const { data: produtos, error: erroProdutos } =
            await supabase
                .from("produtos")
                .select("id, nome, preco_venda, estoque")
                .in("id", ids)
                .eq("ativo", true);

        if (erroProdutos) {
            throw erroProdutos;
        }

        if (!produtos || produtos.length !== ids.length) {
            return res.status(400).json({
                erro: "Um ou mais produtos não estão disponíveis."
            });
        }

        let totalCentavos = 0;
        const itensPedido = [];

        for (const produto of produtos) {
            const quantidade = quantidades.get(produto.id);

            if (produto.estoque < quantidade) {
                return res.status(400).json({
                    erro: `Estoque insuficiente para ${produto.nome}.`
                });
            }

            const precoCentavos = Math.round(
                Number(produto.preco_venda) * 100
            );

            const subtotalCentavos =
                precoCentavos * quantidade;

            totalCentavos += subtotalCentavos;

            itensPedido.push({
                produto_id: produto.id,
                nome_produto: produto.nome,
                quantidade,
                preco_unitario: (precoCentavos / 100).toFixed(2),
                subtotal: (subtotalCentavos / 100).toFixed(2)
            });
        }

        const total = (totalCentavos / 100).toFixed(2);

        if (totalCentavos <= 0) {
            return res.status(400).json({
                erro: "Valor do pedido inválido."
            });
        }

        // Cadastrar cliente
        const { data: cliente, error: erroCliente } =
            await supabase
                .from("clientes")
                .insert({
                    nome: nome.trim(),
                    email: email.trim().toLowerCase(),
                    telefone: telefone || null
                })
                .select("id")
                .single();

        if (erroCliente) {
            throw erroCliente;
        }

        // Registrar pedido
        const { data: pedido, error: erroPedido } =
            await supabase
                .from("pedidos")
                .insert({
                    cliente_id: cliente.id,
                    status: "aguardando_pagamento",
                    forma_pagamento,
                    total,
                    endereco: endereco || null,
                    numero: numero || null,
                    complemento: complemento || null,
                    bairro: bairro || null,
                    cidade: cidade || null,
                    estado: estado || null,
                    cep: cep || null
                })
                .select("id, codigo")
                .single();

        if (erroPedido) {
            throw erroPedido;
        }

        // Registrar itens do pedido
        const itensComPedido = itensPedido.map(item => ({
            ...item,
            pedido_id: pedido.id
        }));

        const { error: erroItens } = await supabase
            .from("itens_pedido")
            .insert(itensComPedido);

        if (erroItens) {
            await supabase
                .from("pedidos")
                .update({ status: "erro_pagamento" })
                .eq("id", pedido.id);

            throw erroItens;
        }

         // Preparar cobrança conforme a forma de pagamento
        let corpoMP;

        if (forma_pagamento === "pix") {
            corpoMP = {
                type: "online",
                processing_mode: "automatic",
                total_amount: total,
                external_reference: pedido.codigo,
                payer: {
                    email: email.trim().toLowerCase(),
                    first_name: "APRO"
                },
                transactions: {
                    payments: [
                        {
                            amount: total,
                            payment_method: {
                                id: "pix",
                                type: "bank_transfer"
                            }
                        }
                    ]
                }
            };
        } else {
            corpoMP = {
                type: "online",
                processing_mode: "manual",
                capture_mode: "automatic_async",
                total_amount: total,
                external_reference: pedido.codigo,
                description: `Pedido S Modas ${pedido.codigo}`,
                payer: {
                    email: email.trim().toLowerCase()
                },
                items: itensPedido.map(item => ({
                    title: item.nome_produto,
                    quantity: item.quantidade,
                    unit_price: item.preco_unitario
                })),
                config: {
                    payment_method: {
                        not_allowed_types: ["ticket"]
                    }
                }
            };
        }

        // Enviar cobrança ao Mercado Pago
        const respostaMP = await fetch(
            "https://api.mercadopago.com/v1/orders",
            {
                method: "POST",
                headers: {
                    "Authorization":
                        `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`,
                    "Content-Type": "application/json",
                    "X-Idempotency-Key": crypto.randomUUID()
                },
                body: JSON.stringify(corpoMP)
            }
        );

        const dadosMP = await respostaMP.json();

        // Identificar os dados do pagamento Pix
        const pagamentoMP = dadosMP.transactions?.payments?.[0];
        const metodoMP = pagamentoMP?.payment_method;

        const pixValido =
            forma_pagamento === "pix" &&
            metodoMP?.qr_code &&
            metodoMP?.qr_code_base64;

        const cartaoValido =
            forma_pagamento === "cartao" &&
            dadosMP.checkout_url;

        // Verificar se o Mercado Pago criou a cobrança
        if (!respostaMP.ok || !(pixValido || cartaoValido)) {
            console.error(
                "Erro Mercado Pago:",
                dadosMP.message || dadosMP.error || dadosMP
            );

            await supabase
                .from("pedidos")
                .update({ status: "erro_pagamento" })
                .eq("id", pedido.id);

            return res.status(502).json({
                erro: "Não foi possível gerar o pagamento."
            });
        }

        // Salvar identificação da cobrança
        const { error: erroAtualizacao } = await supabase
            .from("pedidos")
            .update({
                mercadopago_order_id: dadosMP.id,
                checkout_url: dadosMP.checkout_url || null
            })
            .eq("id", pedido.id);

        if (erroAtualizacao) {
            console.error(
                "Erro ao salvar cobrança:",
                erroAtualizacao.message
            );

            return res.status(500).json({
                erro: "Pagamento criado, mas não foi possível atualizar o pedido. Entre em contato com a loja."
            });
        }

        // Retornar os dados conforme a forma de pagamento
        if (forma_pagamento === "pix") {
            return res.status(201).json({
                mensagem: "Pix gerado com sucesso!",
                pedido_id: pedido.id,
                forma_pagamento: "pix",
                qr_code: metodoMP.qr_code,
                qr_code_base64: metodoMP.qr_code_base64,
                ticket_url: metodoMP.ticket_url || null
            });
        }

        return res.status(201).json({
            mensagem: "Pedido criado com sucesso!",
            pedido_id: pedido.id,
            forma_pagamento: "cartao",
            checkout_url: dadosMP.checkout_url
        });

    } catch (erro) {
        console.error("Erro ao criar pedido:", erro.message);

        return res.status(500).json({
            erro: "Não foi possível finalizar o pedido."
        });
    }
});

// ==========================================
// 18. WEBHOOK MERCADO PAGO
// ==========================================

app.post("/api/webhooks/mercadopago", async (req, res) => {
    try {
        const assinatura = req.headers["x-signature"];
        const requestId = req.headers["x-request-id"];
        const dataIdOriginal = String(
            req.query["data.id"] || req.body?.data?.id || ""
        );
        const dataId = dataIdOriginal.toLowerCase();

        const chaveSecreta =
            process.env.MERCADOPAGO_WEBHOOK_SECRET;

        if (!assinatura || !dataId || !chaveSecreta) {
            return res.status(401).json({
                erro: "Notificação não autenticada."
            });
        }

        // Extrair timestamp e hash da assinatura
        const partes = {};

        assinatura.split(",").forEach(parte => {
            const [chave, valor] = parte.trim().split("=");
            partes[chave] = valor;
        });

        const timestamp = partes.ts;
        const hashRecebido = partes.v1;

        if (!timestamp || !hashRecebido) {
            return res.status(401).json({
                erro: "Assinatura inválida."
            });
        }

        // Montar manifesto conforme documentação do Mercado Pago
        let manifesto = `id:${dataId};`;

        if (requestId) {
            manifesto += `request-id:${requestId};`;
        }

        manifesto += `ts:${timestamp};`;

        // Calcular assinatura esperada
        const hashEsperado = crypto
            .createHmac("sha256", chaveSecreta)
            .update(manifesto)
            .digest("hex");

        const bufferEsperado = Buffer.from(hashEsperado, "hex");
        const bufferRecebido = Buffer.from(hashRecebido, "hex");

        if (
            bufferEsperado.length !== bufferRecebido.length ||
            !crypto.timingSafeEqual(
                bufferEsperado,
                bufferRecebido
            )
        ) {
            return res.status(401).json({
                erro: "Assinatura não autorizada."
            });
        }

        // Consultar a Order diretamente no Mercado Pago
        const respostaMP = await fetch(
            `https://api.mercadopago.com/v1/orders/${encodeURIComponent(dataIdOriginal)}`,
            {
                headers: {
                    "Authorization":
                        `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`
                }
            }
        );

        const ordem = await respostaMP.json();

        if (!respostaMP.ok) {
            console.error("ERRO AO CONSULTAR ORDER:", {
                statusHTTP: respostaMP.status,
                idRecebido: dataId,
                resposta: ordem
            });

            return res.status(502).json({
                erro: "Não foi possível consultar o pedido."
            });
        }

        // Registrar informações para conferência
        console.log("WEBHOOK MERCADO PAGO RECEBIDO:", {
            orderId: ordem.id,
            status: ordem.status,
            statusDetail: ordem.status_detail,
            externalReference: ordem.external_reference
        });

        // Atualizar o pedido correspondente no Supabase
        const codigoPedido = ordem.external_reference;

        if (!codigoPedido) {
            return res.status(400).json({
                erro: "Pedido sem referência externa."
            });
        }

        // Buscar o pedido no Supabase
        const { data: pedidoBanco, error: erroBuscaPedido } =
            await supabase
                .from("pedidos")
                .select("id, codigo, total, status, mercadopago_order_id")
                .eq("codigo", codigoPedido)
                .eq("mercadopago_order_id", String(ordem.id))
                .maybeSingle();
        
        if (erroBuscaPedido) {
            throw erroBuscaPedido;
        }
        
        if (!pedidoBanco) {
            console.error("Pedido não encontrado para esta Order.");
        
            return res.status(404).json({
                erro: "Pedido não encontrado."
            });
        }
        
        // Converter valores para centavos
        const totalLocalCentavos = Math.round(
            Number(pedidoBanco.total) * 100
        );
        
        const totalMercadoPagoCentavos = Math.round(
            Number(ordem.total_amount) * 100
        );
        
        // Conferir valor e moeda
        if (
            !Number.isSafeInteger(totalLocalCentavos) ||
            !Number.isSafeInteger(totalMercadoPagoCentavos) ||
            totalLocalCentavos !== totalMercadoPagoCentavos ||
            ordem.currency !== "BRL" ||
            ordem.country_code !== "BRA"
        ) {
            console.error("DIVERGÊNCIA NO PAGAMENTO:", {
                pedidoId: pedidoBanco.id,
                totalLocal: pedidoBanco.total,
                totalMercadoPago: ordem.total_amount,
                moeda: ordem.currency,
                pais: ordem.country_code
            });
        
            return res.status(409).json({
                erro: "O valor ou a moeda do pagamento não corresponde ao pedido."
            });
        }
        let novoStatus = null;

        if (
            ordem.status === "processed" &&
            ordem.status_detail === "accredited"
        ) {
            novoStatus = "pago";
        } else if (ordem.status === "canceled") {
            novoStatus = "cancelado";
        }

        if (novoStatus === "pago") {
            
    const totalPagoCentavos = Math.round(
        Number(ordem.total_paid_amount) * 100
    );

    if (
        !Number.isSafeInteger(totalPagoCentavos) ||
        totalPagoCentavos !== totalLocalCentavos
    ) {
        console.error("VALOR PAGO DIVERGENTE:", {
            esperado: pedidoBanco.total,
            recebido: ordem.total_paid_amount
        });

        return res.status(409).json({
            erro: "O valor efetivamente pago não corresponde ao pedido."
        });
    }

    // Processa o pedido, registra as vendas e baixa o estoque
    const { data: resultado, error: erroProcessamento } =
        await supabase.rpc("processar_pedido_pago", {
            p_codigo: codigoPedido,
            p_mercadopago_order_id: String(ordem.id)
        });

    if (erroProcessamento) {
        console.error(
            "Erro ao processar pedido pago:",
            erroProcessamento.message
        );

        throw erroProcessamento;
    }

    console.log("PEDIDO PAGO PROCESSADO:", resultado);

} else if (novoStatus === "cancelado") {
    // Atualiza somente pedidos que ainda não foram pagos
    const { data: pedidoAtualizado, error: erroPedido } =
        await supabase
            .from("pedidos")
            .update({ status: "cancelado" })
            .eq("codigo", codigoPedido)
            .eq("mercadopago_order_id", String(ordem.id))
            .neq("status", "pago")
            .select("id, codigo, status")
            .maybeSingle();

    if (erroPedido) {
        throw erroPedido;
    }

    if (!pedidoAtualizado) {
        const { data: pedidoExistente, error: erroBusca } =
            await supabase
                .from("pedidos")
                .select("id, status")
                .eq("codigo", codigoPedido)
                .eq("mercadopago_order_id", String(ordem.id))
                .maybeSingle();

        if (erroBusca) {
            throw erroBusca;
        }

        if (!pedidoExistente) {
            return res.status(404).json({
                erro: "Pedido não encontrado."
            });
        }

        if (pedidoExistente.status === "pago") {
            return res.status(200).json({
                mensagem: "Pedido já estava pago. Cancelamento ignorado."
            });
        }
    }

    console.log("PEDIDO CANCELADO:", pedidoAtualizado);
}

        return res.status(200).json({
            mensagem: "Notificação recebida e processada."
        });

    } catch (erro) {
        console.error(
            "Erro no webhook Mercado Pago:",
            erro.message
        );

        return res.status(500).json({
            erro: "Erro ao processar notificação."
        });
    }
});

// ==========================================
// 19. INICIAR SERVIDOR
// ==========================================

const PORT = process.env.PORT || 3000;

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Servidor S Modas rodando na porta ${PORT}`);
    });
}

// Exporta a aplicação para a Vercel
module.exports = app;
