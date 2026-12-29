// A loja inteira no navegador: mesmas rotas e mesmas regras da API, guardadas em localStorage.
import * as regras from './regras.js';
import { configInicial, grupos, opcoesIniciais, produtosIniciais } from './dados-iniciais.js';
import { guardado } from './util.js';

const LOCAL = 'carioca_demonstracao_3'; // mudar o número recomeça a demonstração de todo mundo
const GUARDADOS = 600; // os pedidos mais antigos saem, para caber no localStorage
const numerar = (lista) => lista.map((item, i) => ({ id: i + 1, ...item }));

/** A loja como ela começa: cardápio inicial e nenhum pedido. */
const lojaNova = () => ({
    // Aberta o dia todo, para quem visita de qualquer fuso conseguir testar.
    config: {
        pausada: false,
        horarios: configInicial.horarios.map(() => ({ aberto: true, abre: '00:00', fecha: '00:00' })),
    },
    produtos: numerar(produtosIniciais),
    opcoes: numerar(opcoesIniciais),
    pedidos: [],
});

// Sem ninguém do outro lado, o pedido anda sozinho: segundos até cada situação.
const ANDAMENTO = { concluido: 45, pronto: 25, aceito: 8, novo: 0 };
const situacaoAgora = (pedido) => {
    const segundos = (Date.now() - Date.parse(pedido.criado_em)) / 1000;
    return Object.keys(ANDAMENTO).find((status) => segundos >= ANDAMENTO[status]) ?? 'novo';
};

const erro = (mensagem, status) => Object.assign(new Error(mensagem), { status });

/** Faz o papel da API: recebe a mesma chamada e devolve a mesma resposta. */
export async function responder(metodo, caminho, corpo) {
    const salva = guardado.ler(LOCAL);
    const loja = salva ?? lojaNova();
    const gravar = (resposta) => {
        try {
            guardado.gravar(LOCAL, loja);
        } catch {
            throw erro('O navegador ficou sem espaço para a demonstração. Use uma foto menor.', 507);
        }
        return structuredClone(resposta);
    };
    // Consultar não regrava nada, a não ser na primeira visita.
    const ler = (resposta) => (salva ? structuredClone(resposta) : gravar(resposta));
    const [area, recurso] = caminho.split('/').slice(1);
    const cardapio = { produtos: loja.produtos, opcoes: loja.opcoes, grupos };

    if (area === 'cardapio')
        return ler({ ...cardapio, produtos: loja.produtos.filter((p) => p.ativo), config: loja.config });
    if (area === 'pedidos' && metodo === 'POST') {
        const pedido = {
            ...regras.montarPedido(cardapio, loja.config, corpo),
            chave: crypto.randomUUID(),
            id: (loja.pedidos.at(-1)?.id ?? 0) + 1,
            status: 'novo',
            motivo: '',
            criado_em: new Date().toISOString(),
        };
        loja.pedidos = [...loja.pedidos, pedido].slice(-GUARDADOS);
        return gravar(pedido);
    }
    if (area === 'pedidos') {
        const pedido = loja.pedidos.find((p) => p.chave === recurso);
        if (!pedido) throw erro('Não encontrado.', 404);
        return { ...pedido, status: situacaoAgora(pedido) };
    }
    throw erro('Não encontrado.', 404);
}
