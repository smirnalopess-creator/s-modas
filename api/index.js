
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { createClient } = require("@supabase/supabase-js");
const path = require("path");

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
    "DEMO_PASSWORD"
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
 // 11. CONSULTAR PRODUTOS DO ESTOQUE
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
// 12. CADASTRAR PRODUTO NO ESTOQUE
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
// 13. EDITAR PRODUTO DO ESTOQUE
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
// 14. CONSULTAR ALERTAS DE ESTOQUE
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
// 15. DESATIVAR PRODUTO DO ESTOQUE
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
// 16. INICIAR SERVIDOR
// ==========================================

const PORT = process.env.PORT || 3000;

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Servidor S Modas rodando na porta ${PORT}`);
    });
}

// Exporta a aplicação para a Vercel
module.exports = app;
