
// ==========================================
// CONFIGURAÇÃO DA API
// ==========================================

const API_URL = window.location.origin;

let vendas = [];
let produtos = [];
let graficoVendas = null;
let graficoCategorias = null;

// ==========================================
// ELEMENTOS DA TELA
// ==========================================

const telaLogin = document.getElementById("telaLogin");
const painelVendas = document.getElementById("painelVendas");

const formLogin = document.getElementById("formLogin");
const formVenda = document.getElementById("formVenda");
const formProduto = document.getElementById("formProduto");

const mensagem = document.getElementById("mensagem");
const mensagemVenda = document.getElementById("mensagemVenda");
const mensagemProduto = document.getElementById("mensagemProduto");

const listaVendas = document.getElementById("listaVendas");
const listaProdutos = document.getElementById("listaProdutos");
const valorTotal = document.getElementById("valorTotal");

const vendaId = document.getElementById("vendaId");
const cliente = document.getElementById("cliente");
const produto = document.getElementById("produto");
const quantidade = document.getElementById("quantidade");
const formaPagamento = document.getElementById("formaPagamento");

const tituloFormulario = document.getElementById("tituloFormulario");
const btnSalvar = document.getElementById("btnSalvar");
const btnCancelar = document.getElementById("btnCancelar");
const btnSair = document.getElementById("btnSair");

const areaDashboard = document.getElementById("areaDashboard");
const areaVendas = document.getElementById("areaVendas");
const areaProdutos = document.getElementById("areaProdutos");

const btnDashboard = document.getElementById("btnDashboard");
const btnVendas = document.getElementById("btnVendas");
const btnProdutos = document.getElementById("btnProdutos");

// Campos dos produtos
const produtoId = document.getElementById("produtoId");
const codigoProduto = document.getElementById("codigoProduto");
const nomeProduto = document.getElementById("nomeProduto");
const categoriaProduto = document.getElementById("categoriaProduto");
const tamanhoProduto = document.getElementById("tamanhoProduto");
const corProduto = document.getElementById("corProduto");
const custoProduto = document.getElementById("custoProduto");
const precoProduto = document.getElementById("precoProduto");
const estoqueProduto = document.getElementById("estoqueProduto");
const minimoProduto = document.getElementById("minimoProduto");

const tituloProduto = document.getElementById("tituloProduto");
const btnSalvarProduto = document.getElementById("btnSalvarProduto");
const btnCancelarProduto = document.getElementById("btnCancelarProduto");

// ==========================================
// MOSTRAR AS TELAS
// ==========================================

function mostrarPainel() {
    telaLogin.hidden = true;
    painelVendas.hidden = false;
}

function mostrarLogin() {
    painelVendas.hidden = true;
    telaLogin.hidden = false;
}

function mostrarArea(area) {
    areaDashboard.hidden = area !== "dashboard";
    areaVendas.hidden = area !== "vendas";
    areaProdutos.hidden = area !== "produtos";

    if (area === "vendas") {
        carregarVendas();
    }

    if (area === "produtos") {
        carregarProdutos();
        carregarAlertasEstoque();
    }
}

btnDashboard.addEventListener("click", function () {
    mostrarArea("dashboard");
});

btnVendas.addEventListener("click", function () {
    mostrarArea("vendas");
});

btnProdutos.addEventListener("click", function () {
    mostrarArea("produtos");
});

// ==========================================
// COMUNICAÇÃO COM A API
// ==========================================

async function requisicaoAPI(url, opcoes = {}) {
    const token = sessionStorage.getItem("tokenSModas");

    const resposta = await fetch(`${API_URL}${url}`, {
        ...opcoes,
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...opcoes.headers
        }
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
        if (resposta.status === 401) {
            sessionStorage.removeItem("tokenSModas");
            mostrarLogin();
        }

        throw new Error(dados.erro || "Não foi possível realizar a operação.");
    }

    return dados;
}

// ==========================================
// LOGIN
// ==========================================

formLogin.addEventListener("submit", async function (event) {
    event.preventDefault();

    const usuario = document.getElementById("usuario").value.trim();
    const senha = document.getElementById("senha").value;

    mensagem.textContent = "Verificando acesso...";
    mensagem.style.color = "#777";

    try {
        const dados = await requisicaoAPI("/api/login", {
            method: "POST",
            body: JSON.stringify({ usuario, senha })
        });

        sessionStorage.setItem("tokenSModas", dados.token);

        mensagem.textContent = "Login realizado com sucesso!";
        mensagem.style.color = "green";

        formLogin.reset();
        mostrarPainel();

        await carregarVendas();
        await carregarProdutos();
        await carregarAlertasEstoque();

    } catch (erro) {
        mensagem.textContent = erro.message;
        mensagem.style.color = "red";
    }
});

// ==========================================
// CARREGAR VENDAS
// ==========================================

async function carregarVendas() {
    listaVendas.innerHTML = "<p>Carregando vendas...</p>";

    try {
        vendas = await requisicaoAPI("/api/vendas");
        mostrarVendas();
        atualizarDashboard();
        atualizarGraficoVendas();
    } catch (erro) {
        listaVendas.innerHTML = `<p>${escaparHTML(erro.message)}</p>`;
    }
}

// ==========================================
// EXIBIR VENDAS
// ==========================================

function mostrarVendas() {
    listaVendas.innerHTML = "";

    if (vendas.length === 0) {
        listaVendas.innerHTML = "<p>Nenhuma venda cadastrada.</p>";
    }

    let total = 0;

    vendas.forEach(function (venda) {
        total += Number(venda.valor);

        const dataVenda = venda.created_at
            ? new Date(venda.created_at).toLocaleString("pt-BR")
            : "Data não informada";

        const card = document.createElement("div");
        card.className = "venda-card";

        card.innerHTML = `
            <h3>${escaparHTML(venda.produto)}</h3>

            <p><strong>Cliente:</strong>
                ${escaparHTML(venda.cliente)}
            </p>

            <p><strong>Quantidade:</strong>
                ${Number(venda.quantidade) || 1}
            </p>

            <p><strong>Valor total:</strong>
                ${formatarMoeda(venda.valor)}
            </p>

            <p><strong>Forma de pagamento:</strong>
                ${escaparHTML(venda.forma_pagamento || "Não informado")}
            </p>

            <p><strong>Data e hora:</strong>
                ${dataVenda}
            </p>

            <p><strong>Status:</strong>
                ${venda.concluida ? "Concluída" : "Pendente"}
            </p>

            <div class="acoes-venda">
                <button type="button" data-acao="editar" data-id="${venda.id}">
                    Editar
                </button>

                <button type="button" data-acao="concluir" data-id="${venda.id}">
                    ${venda.concluida ? "Reabrir" : "Concluir"}
                </button>

                <button type="button" data-acao="excluir" data-id="${venda.id}">
                    Excluir
                </button>
            </div>
        `;

        listaVendas.appendChild(card);
    });

    valorTotal.textContent = formatarMoeda(total);
}

// ==========================================
// ATUALIZAR DASHBOARD
// ==========================================

function atualizarDashboard() {
    const ativos = produtos.filter(function (item) {
        return item.ativo;
    });

    const estoqueBaixo = ativos.filter(function (item) {
        return Number(item.estoque) > 0 &&
            Number(item.estoque) <= Number(item.estoque_minimo);
    });

    const semEstoque = ativos.filter(function (item) {
        return Number(item.estoque) === 0;
    });

    const faturamento = vendas.reduce(function (total, venda) {
        return total + Number(venda.valor || 0);
    }, 0);

    document.getElementById("dashboardProdutos").textContent = ativos.length;

    document.getElementById("dashboardEstoqueBaixo").textContent = estoqueBaixo.length;

    document.getElementById("dashboardSemEstoque").textContent = semEstoque.length;

    document.getElementById("dashboardVendas").textContent = vendas.length;

    document.getElementById("dashboardFaturamento").textContent = formatarMoeda(faturamento);
}

// ==========================================
// GRÁFICO DE VENDAS
// ==========================================

function atualizarGraficoVendas() {
    const elemento = document.getElementById("graficoVendas");

    if (!elemento || typeof Chart === "undefined") {
        return;
    }

    const vendasPorDia = {};

    vendas.forEach(function (venda) {
        if (!venda.created_at) {
            return;
        }

        const data = new Date(venda.created_at)
            .toLocaleDateString("pt-BR");

        if (!vendasPorDia[data]) {
            vendasPorDia[data] = 0;
        }

        vendasPorDia[data] += Number(venda.valor || 0);
    });

    const datas = Object.keys(vendasPorDia);

    const valores = datas.map(function (data) {
        return vendasPorDia[data];
    });

    if (graficoVendas) {
        graficoVendas.destroy();
    }

    graficoVendas = new Chart(elemento, {
        type: "bar",

        data: {
            labels: datas,

            datasets: [{
                label: "Faturamento por dia",
                data: valores,
                backgroundColor: "#8e44ad",
                borderRadius: 6
            }]
        },

        options: {
            responsive: true,

            maintainAspectRatio: false,

            plugins: {
                legend: {
                    display: true
                }
            },

            scales: {
                y: {
                    beginAtZero: true,

                    ticks: {
                        callback: function (valor) {
                            return valor.toLocaleString("pt-BR", {
                                style: "currency",
                                currency: "BRL"
                            });
                        }
                    }
                }
            }
        }
    });
}

// ==========================================
// GRÁFICO DE PRODUTOS POR CATEGORIA
// ==========================================

function atualizarGraficoCategorias() {
    const elemento = document.getElementById("graficoCategorias");

    if (!elemento || typeof Chart === "undefined") {
        return;
    }

    const categorias = {};

    produtos
        .filter(function (item) {
            return item.ativo;
        })
        .forEach(function (item) {
            const categoria = item.categoria || "Sem categoria";

            categorias[categoria] = (categorias[categoria] || 0) + 1;
        });

    if (graficoCategorias) {
        graficoCategorias.destroy();
    }

    graficoCategorias = new Chart(elemento, {
        type: "doughnut",

        data: {
            labels: Object.keys(categorias),

            datasets: [{
                label: "Produtos",
                data: Object.values(categorias),
                backgroundColor: [
                    "#8e44ad",
                    "#3498db",
                    "#e67e22",
                    "#27ae60",
                    "#e74c3c",
                    "#f1c40f"
                ]
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false
        }
    });
}

// ==========================================
// CADASTRAR E EDITAR VENDA
// ==========================================

formVenda.addEventListener("submit", async function (event) {
    event.preventDefault();

    const id = vendaId.value;

    if (id) {
        mensagemVenda.textContent =
            "A edição de vendas será ajustada na próxima etapa.";
        mensagemVenda.style.color = "red";
        return;
    }

    const dadosVenda = {
        cliente: cliente.value.trim(),
        produto_id: Number(produto.value),
        quantidade: Number(quantidade.value),
        forma_pagamento: formaPagamento.value
    };

    if (
        !dadosVenda.cliente ||
        !dadosVenda.produto_id ||
        !Number.isInteger(dadosVenda.quantidade) ||
        dadosVenda.quantidade <= 0 ||
        !dadosVenda.forma_pagamento
    ) {
        mensagemVenda.textContent = "Preencha todos os campos corretamente.";
        mensagemVenda.style.color = "red";
        return;
    }

    try {
        const resposta = await requisicaoAPI("/api/vendas", {
            method: "POST",
            body: JSON.stringify(dadosVenda)
        });

        mensagemVenda.textContent = resposta.mensagem;
        mensagemVenda.style.color = "green";

        limparFormulario();
        await carregarVendas();
        await carregarProdutos();

    } catch (erro) {
        mensagemVenda.textContent = erro.message;
        mensagemVenda.style.color = "red";
    }
});

// ==========================================
// AÇÕES DAS VENDAS
// ==========================================

listaVendas.addEventListener("click", async function (event) {
    const botao = event.target.closest("button[data-acao]");

    if (!botao) return;

    const id = botao.dataset.id;
    const acao = botao.dataset.acao;

    const venda = vendas.find(item => String(item.id) === String(id));

    if (!venda) return;

    if (acao === "editar") {
        vendaId.value = venda.id;
        cliente.value = venda.cliente;
        produto.value = venda.produto;

        tituloFormulario.textContent = "Editar venda";
        btnSalvar.textContent = "Salvar alterações";
        btnCancelar.hidden = false;

        mensagemVenda.textContent = "";
        formVenda.scrollIntoView({ behavior: "smooth" });
    }

    if (acao === "concluir") {
        try {
            await requisicaoAPI(`/api/vendas/${id}`, {
                method: "PUT",
                body: JSON.stringify({
                    concluida: !venda.concluida
                })
            });

            await carregarVendas();

        } catch (erro) {
            mensagemVenda.textContent = erro.message;
            mensagemVenda.style.color = "red";
        }
    }

    if (acao === "excluir") {
        const confirmar = confirm(
            `Deseja realmente excluir a venda de ${venda.cliente}?`
        );

        if (!confirmar) return;

        try {
            await requisicaoAPI(`/api/vendas/${id}`, {
                method: "DELETE"
            });

            mensagemVenda.textContent = "Venda excluída com sucesso!";
            mensagemVenda.style.color = "green";

            limparFormulario();
            await carregarVendas();

        } catch (erro) {
            mensagemVenda.textContent = erro.message;
            mensagemVenda.style.color = "red";
        }
    }
});

// ==========================================
// LIMPAR FORMULÁRIO DE VENDA
// ==========================================

btnCancelar.addEventListener("click", limparFormulario);

function limparFormulario() {
    formVenda.reset();
    vendaId.value = "";

    quantidade.value = 1;
    produto.value = "";
    formaPagamento.value = "";

    tituloFormulario.textContent = "Cadastrar venda";
    btnSalvar.textContent = "Cadastrar venda";
    btnCancelar.hidden = true;
}

// ==========================================
// CARREGAR PRODUTOS
// ==========================================

async function carregarProdutos() {
    listaProdutos.innerHTML = "<p>Carregando produtos...</p>";

    try {
        produtos = await requisicaoAPI("/api/produtos");

        mostrarProdutos();
        preencherProdutosVenda();
        atualizarDashboard();
        atualizarGraficoCategorias();

    } catch (erro) {
        listaProdutos.innerHTML = `<p>${escaparHTML(erro.message)}</p>`;
    }
}

// ==========================================
// CARREGAR ALERTAS DE ESTOQUE
// ==========================================

async function carregarAlertasEstoque() {
    const listaAlertas = document.getElementById("listaAlertas");

    listaAlertas.innerHTML = "<p>Carregando alertas...</p>";

    try {
        const resultado = await requisicaoAPI("/api/produtos/alertas/estoque");

        if (resultado.total === 0) {
            listaAlertas.innerHTML = "<p>Nenhum alerta de estoque. Tudo certo!</p>";
            return;
        }

        listaAlertas.innerHTML = "";

        resultado.alertas.forEach(function (item) {
            const alerta = document.createElement("div");
            alerta.className = item.situacao === "SEM ESTOQUE"
                ? "alerta-estoque sem-estoque"
                : "alerta-estoque";

            alerta.innerHTML = `
                <p><strong>${escaparHTML(item.nome)}</strong></p>
                <p>Código: ${escaparHTML(item.codigo)}</p>
                <p>Estoque atual: ${item.estoque}</p>
                <p>Estoque mínimo: ${item.estoque_minimo}</p>
                <p class="situacao-alerta">${escaparHTML(item.situacao)}</p>
            `;

            listaAlertas.appendChild(alerta);
        });

    } catch (erro) {
        listaAlertas.innerHTML = `<p>${escaparHTML(erro.message)}</p>`;
    }
}

function preencherProdutosVenda() {
    produto.innerHTML = '<option value="">Selecione um produto</option>';

    const disponiveis = produtos.filter(
        item => item.ativo && Number(item.estoque) > 0
    );

    disponiveis.forEach(item => {
        const opcao = document.createElement("option");

        opcao.value = item.id;
        opcao.textContent =
            `${item.nome} - ${formatarMoeda(item.preco_venda)} - Estoque: ${item.estoque}`;

        produto.appendChild(opcao);
    });
}

// ==========================================
// EXIBIR PRODUTOS E ALERTAS DE ESTOQUE
// ==========================================

function mostrarProdutos() {
    listaProdutos.innerHTML = "";

    const ativos = produtos.filter(item => item.ativo);
    const estoqueBaixo = ativos.filter(
        item => Number(item.estoque) <= Number(item.estoque_minimo)
    );

    document.getElementById("totalProdutos").textContent = ativos.length;
    document.getElementById("estoqueBaixo").textContent = estoqueBaixo.length;

    if (produtos.length === 0) {
        listaProdutos.innerHTML = "<p>Nenhum produto cadastrado.</p>";
        return;
    }

    produtos.forEach(function (item) {
        const card = document.createElement("div");
        card.className = "venda-card";

        const baixo = item.ativo &&
            Number(item.estoque) <= Number(item.estoque_minimo);

        card.innerHTML = `
            <h3>${escaparHTML(item.nome)}</h3>

            <p><strong>Código:</strong> ${escaparHTML(item.codigo)}</p>
            <p><strong>Categoria:</strong> ${escaparHTML(item.categoria)}</p>
            <p><strong>Tamanho:</strong> ${escaparHTML(item.tamanho || "-")}</p>
            <p><strong>Cor:</strong> ${escaparHTML(item.cor || "-")}</p>
            <p><strong>Preço de custo:</strong> ${formatarMoeda(item.preco_custo)}</p>
            <p><strong>Preço de venda:</strong> ${formatarMoeda(item.preco_venda)}</p>
            <p><strong>Estoque:</strong> ${item.estoque} unidade(s)</p>
            <p><strong>Estoque mínimo:</strong> ${item.estoque_minimo}</p>

            <p><strong>Situação:</strong>
                ${item.ativo ? "Ativo" : "Inativo"}
            </p>

            ${baixo ? '<p style="color:red;font-weight:bold;">Atenção: estoque baixo!</p>' : ""}

            ${item.ativo ? `
                <div class="acoes-venda">
                    <button type="button" data-produto-acao="editar" data-id="${item.id}">
                        Editar
                    </button>

                    <button type="button" data-produto-acao="desativar" data-id="${item.id}">
                        Desativar
                    </button>
                </div>
            ` : ""}
        `;

        listaProdutos.appendChild(card);
    });
}

// ==========================================
// CADASTRAR E EDITAR PRODUTO
// ==========================================

formProduto.addEventListener("submit", async function (event) {
    event.preventDefault();

    const id = produtoId.value;

    const dadosProduto = {
        codigo: codigoProduto.value.trim(),
        nome: nomeProduto.value.trim(),
        categoria: categoriaProduto.value.trim(),
        tamanho: tamanhoProduto.value.trim(),
        cor: corProduto.value.trim(),
        preco_custo: Number(custoProduto.value),
        preco_venda: Number(precoProduto.value),
        estoque: Number(estoqueProduto.value),
        estoque_minimo: Number(minimoProduto.value)
    };

    if (
        !dadosProduto.codigo ||
        !dadosProduto.nome ||
        !dadosProduto.categoria ||
        !Number.isFinite(dadosProduto.preco_custo) ||
        !Number.isFinite(dadosProduto.preco_venda) ||
        !Number.isInteger(dadosProduto.estoque) ||
        !Number.isInteger(dadosProduto.estoque_minimo) ||
        dadosProduto.preco_custo < 0 ||
        dadosProduto.preco_venda < 0 ||
        dadosProduto.estoque < 0 ||
        dadosProduto.estoque_minimo < 0
    ) {
        mensagemProduto.textContent = "Confira os campos e informe valores válidos.";
        mensagemProduto.style.color = "red";
        return;
    }

    try {
        if (id) {
            await requisicaoAPI(`/api/produtos/${id}`, {
                method: "PUT",
                body: JSON.stringify(dadosProduto)
            });

            mensagemProduto.textContent = "Produto atualizado com sucesso!";
        } else {
            await requisicaoAPI("/api/produtos", {
                method: "POST",
                body: JSON.stringify(dadosProduto)
            });

            mensagemProduto.textContent = "Produto cadastrado com sucesso!";
        }

        mensagemProduto.style.color = "green";

        limparFormularioProduto();
        await carregarProdutos();

    } catch (erro) {
        mensagemProduto.textContent = erro.message;
        mensagemProduto.style.color = "red";
    }
});

// ==========================================
// AÇÕES DOS PRODUTOS
// ==========================================

listaProdutos.addEventListener("click", async function (event) {
    const botao = event.target.closest("button[data-produto-acao]");

    if (!botao) return;

    const id = botao.dataset.id;
    const acao = botao.dataset.produtoAcao;

    const item = produtos.find(
        produto => String(produto.id) === String(id)
    );

    if (!item) return;

    if (acao === "editar") {
        produtoId.value = item.id;
        codigoProduto.value = item.codigo;
        nomeProduto.value = item.nome;
        categoriaProduto.value = item.categoria;
        tamanhoProduto.value = item.tamanho || "";
        corProduto.value = item.cor || "";
        custoProduto.value = item.preco_custo;
        precoProduto.value = item.preco_venda;
        estoqueProduto.value = item.estoque;
        minimoProduto.value = item.estoque_minimo;

        tituloProduto.textContent = "Editar produto";
        btnSalvarProduto.textContent = "Salvar alterações";
        btnCancelarProduto.hidden = false;

        mensagemProduto.textContent = "";
        formProduto.scrollIntoView({ behavior: "smooth" });
    }

    if (acao === "desativar") {
        const confirmar = confirm(
            `Deseja realmente desativar o produto ${item.nome}?`
        );

        if (!confirmar) return;

        try {
            await requisicaoAPI(`/api/produtos/${id}/desativar`, {
                method: "PUT"
            });

            mensagemProduto.textContent = "Produto desativado com sucesso!";
            mensagemProduto.style.color = "green";

            await carregarProdutos();

        } catch (erro) {
            mensagemProduto.textContent = erro.message;
            mensagemProduto.style.color = "red";
        }
    }
});

// ==========================================
// LIMPAR FORMULÁRIO DE PRODUTO
// ==========================================

btnCancelarProduto.addEventListener("click", limparFormularioProduto);

function limparFormularioProduto() {
    formProduto.reset();

    produtoId.value = "";
    custoProduto.value = "0";
    estoqueProduto.value = "0";
    minimoProduto.value = "0";

    tituloProduto.textContent = "Cadastrar produto";
    btnSalvarProduto.textContent = "Cadastrar produto";
    btnCancelarProduto.hidden = true;
}

// ==========================================
// SAIR DO SISTEMA
// ==========================================

btnSair.addEventListener("click", function () {
    sessionStorage.removeItem("tokenSModas");

    vendas = [];
    produtos = [];

    limparFormulario();
    limparFormularioProduto();
    formLogin.reset();

    mensagem.textContent = "";
    mensagemVenda.textContent = "";
    mensagemProduto.textContent = "";

    mostrarLogin();
});

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================

function formatarMoeda(numero) {
    return Number(numero).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function escaparHTML(texto) {
    return String(texto).replace(/[&<>"']/g, function (caractere) {
        const caracteres = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return caracteres[caractere];
    });
}

// ==========================================
// INICIAR SISTEMA
// ==========================================

async function iniciarSistema() {
    const token = sessionStorage.getItem("tokenSModas");

    if (token) {
        mostrarPainel();
        await carregarVendas();
        await carregarProdutos();
        await carregarAlertasEstoque();
    } else {
        mostrarLogin();
    }
}

iniciarSistema();
