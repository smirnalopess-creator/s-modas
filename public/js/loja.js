
const listaProdutos = document.getElementById("listaProdutos");
const quantidadeCarrinho = document.getElementById("quantidadeCarrinho");
const abrirCarrinho = document.getElementById("abrirCarrinho");
const areaCarrinho = document.getElementById("areaCarrinho");
const itensCarrinho = document.getElementById("itensCarrinho");
const totalCarrinho = document.getElementById("totalCarrinho");

let produtos = [];
let carrinho = [];

function formatarMoeda(valor) {
    return Number(valor).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

// ==========================================
// CARREGAR PRODUTOS DA LOJA
// ==========================================

async function carregarProdutos() {
    try {
        const resposta = await fetch("/api/loja/produtos");

        if (!resposta.ok) {
            throw new Error("Erro ao consultar produtos.");
        }

        produtos = await resposta.json();

        mostrarProdutos();

    } catch (erro) {
        console.error(erro);

        listaProdutos.textContent =
            "Não foi possível carregar os produtos.";
    }
}

// ==========================================
// MOSTRAR PRODUTOS
// ==========================================


function mostrarProdutos() {
    listaProdutos.innerHTML = "";

    if (produtos.length === 0) {
        listaProdutos.textContent = "Nenhum produto disponível.";
        return;
    }

    produtos.forEach(function (produto) {
        const card = document.createElement("article");
        card.className = "produto-card";

        const imagens = {
            "Blusa Feminina": "img/produto-blusa-basica.jpg",
            "Calça Jeans": "img/produto-calca-jeans.jpg",
            "Blusa Manga Curta": "img/produto-blusa-manga-curta.jpg",
            "Vestido Floral": "img/produto-vestido.jpg",
            "Blusa Regata": "img/produto-blusa-regata.jpg"
        };

        const nomeExibicao = produto.nome === "Blusa MangaCurta"
            ? "Blusa Manga Curta"
            : produto.nome;

        // Foto do produto
        const imagem = document.createElement("img");

        imagem.src = produto.imagem || imagens[nomeExibicao] || imagens[produto.nome] || "";
        imagem.alt = nomeExibicao;
        imagem.className = "foto-produto";

        imagem.onerror = function () {
            const semFoto = document.createElement("div");
            semFoto.className = "foto-indisponivel";
            semFoto.textContent = "Foto indisponível";

            imagem.replaceWith(semFoto);
        };

        card.appendChild(imagem);

        // Nome
        const nome = document.createElement("h3");
        nome.textContent = nomeExibicao;

        // Preço
        const preco = document.createElement("p");
        preco.className = "preco";
        preco.textContent = formatarMoeda(produto.preco_venda);

        // Botão
        const botao = document.createElement("button");
        botao.innerHTML = "🛒 Adicionar ao carrinho";

        botao.addEventListener("click", function () {
            adicionarCarrinho(produto.id);
        });

        card.append(nome, preco, botao);

        listaProdutos.appendChild(card);
    });
}

// ==========================================
// ADICIONAR AO CARRINHO
// ==========================================

function adicionarCarrinho(id) {
    const produto = produtos.find(function (item) {
        return item.id === id;
    });

    if (!produto) {
        alert("Produto não encontrado.");
        return;
    }

    const item = carrinho.find(function (item) {
        return item.id === id;
    });

    if (item) {
        if (item.quantidade >= produto.estoque) {
            alert("Quantidade máxima disponível em estoque.");
            return;
        }

        item.quantidade++;

    } else {
        carrinho.push({
            id: produto.id,
            nome: produto.nome,
            preco: Number(produto.preco_venda),
            quantidade: 1,
            estoque: produto.estoque
        });
    }

    atualizarCarrinho();
}

// ==========================================
// ATUALIZAR CARRINHO
// ==========================================

function atualizarCarrinho() {
    itensCarrinho.innerHTML = "";

    let total = 0;
    let quantidade = 0;

    carrinho.forEach(function (item) {
        const subtotal = item.preco * item.quantidade;

        total += subtotal;
        quantidade += item.quantidade;

        const linha = document.createElement("div");
        linha.className = "item-carrinho";

        const descricao = document.createElement("span");
        descricao.textContent =
            item.nome + " - " +
            item.quantidade + " x " +
            formatarMoeda(item.preco);

        const remover = document.createElement("button");
        remover.textContent = "Remover";

        remover.addEventListener("click", function () {
            removerCarrinho(item.id);
        });

        linha.append(descricao, remover);
        itensCarrinho.appendChild(linha);
    });

    quantidadeCarrinho.textContent = quantidade;
    totalCarrinho.textContent = formatarMoeda(total);
}

// ==========================================
// REMOVER DO CARRINHO
// ==========================================

function removerCarrinho(id) {
    carrinho = carrinho.filter(function (item) {
        return item.id !== id;
    });

    atualizarCarrinho();
}

// ==========================================
// ABRIR E FECHAR CARRINHO
// ==========================================

abrirCarrinho.addEventListener("click", function () {
    areaCarrinho.hidden = false;

    areaCarrinho.scrollIntoView({
        behavior: "smooth"
    });
});

document.getElementById("fecharCarrinho")
    .addEventListener("click", function () {
        areaCarrinho.hidden = true;
    });

// ==========================================
// FINALIZAR COMPRA
// ==========================================

const finalizarCompra = document.getElementById("finalizarCompra");
const formularioCliente = document.getElementById("formularioCliente");

// ==========================================
// MOSTRAR FORMULÁRIO DO CLIENTE
// ==========================================

finalizarCompra.addEventListener("click", function () {
    if (carrinho.length === 0) {
        alert("Seu carrinho está vazio.");
        return;
    }

    formularioCliente.hidden = false;
    formularioCliente.scrollIntoView({
        behavior: "smooth"
    });
});

// ==========================================
// ENVIAR PEDIDO PARA O BACKEND
// ==========================================

formularioCliente.addEventListener("submit", async function (evento) {
    evento.preventDefault();

    if (carrinho.length === 0) {
        alert("Seu carrinho está vazio.");
        return;
    }

    const botaoEnviar = formularioCliente.querySelector(
        'button[type="submit"]'
    );

    botaoEnviar.disabled = true;
    botaoEnviar.textContent = "Gerando pagamento...";

    const dadosPedido = {
        nome: document.getElementById("nomeCliente").value.trim(),
        email: document.getElementById("emailCliente").value.trim(),
        telefone: document.getElementById("telefoneCliente").value.trim(),
        cep: document.getElementById("cepCliente").value.trim(),
        endereco: document.getElementById("enderecoCliente").value.trim(),
        numero: document.getElementById("numeroCliente").value.trim(),
        complemento: document.getElementById("complementoCliente").value.trim(),
        bairro: document.getElementById("bairroCliente").value.trim(),
        cidade: document.getElementById("cidadeCliente").value.trim(),
        estado: document.getElementById("estadoCliente").value.trim().toUpperCase(),
        forma_pagamento: document.querySelector(
            'input[name="formaPagamento"]:checked'
        )?.value,

        itens: carrinho.map(function (item) {
            return {
                produto_id: item.id,
                quantidade: item.quantidade
            };
        })
    };

    try {
        const resposta = await fetch("/api/loja/pedidos", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(dadosPedido)
        });

        const resultado = await resposta.json();

        if (!resposta.ok) {
            throw new Error(
                resultado.erro || "Não foi possível gerar o pagamento."
            );
        }

          if (resultado.forma_pagamento === "pix") {
            if (!resultado.qr_code || !resultado.qr_code_base64) {
                throw new Error("O Mercado Pago não retornou os dados do Pix.");
            }

            document.getElementById("formularioCliente").hidden = true;

            const areaPix = document.getElementById("areaPagamentoPix");
            const imagemPix = document.getElementById("imagemQRCodePix");
            const codigoPix = document.getElementById("codigoPix");

            imagemPix.src = `data:image/png;base64,${resultado.qr_code_base64}`;
            codigoPix.value = resultado.qr_code;

            areaPix.hidden = false;
            areaPix.scrollIntoView({ behavior: "smooth" });

            document.getElementById("mensagemPix").textContent =
                "Pedido criado! Aguardando confirmação do pagamento.";

            return;
        }

        if (resultado.forma_pagamento === "cartao" && resultado.checkout_url) {
            alert("Pedido criado! Você será direcionado ao Mercado Pago.");
            window.location.href = resultado.checkout_url;
            return;
        }

        throw new Error("O Mercado Pago não retornou os dados do pagamento.");

    } catch (erro) {
        console.error("Erro ao finalizar compra:", erro);

        alert(erro.message);

        botaoEnviar.disabled = false;
        botaoEnviar.textContent = "Ir para pagamento";
    }
});

// ==========================================
// COPIAR CÓDIGO PIX
// ==========================================

document.getElementById("copiarCodigoPix").addEventListener("click", async function () {
    const codigo = document.getElementById("codigoPix").value;

    try {
        await navigator.clipboard.writeText(codigo);

        document.getElementById("mensagemPix").textContent =
            "Código Pix copiado! Agora cole no aplicativo do seu banco.";

    } catch (erro) {
        document.getElementById("mensagemPix").textContent =
            "Não foi possível copiar automaticamente. Selecione e copie o código manualmente.";
    }
});

// ==========================================
// INICIAR LOJA
// ==========================================

carregarProdutos();
