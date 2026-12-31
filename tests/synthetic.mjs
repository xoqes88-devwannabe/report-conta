// Gera um JSON sintético com o esquema da app. Não usa dados reais.
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function addMonth(y, m, k) {
  const t = y * 12 + m + k;
  return { year: Math.floor(t / 12), month: t % 12 };
}

export function makeSynthetic(opt = {}) {
  const n = opt.months || 11;
  const startYear = opt.startYear || 2026;
  const startMonth = opt.startMonth || 0;
  const keys = [];
  const labels = [];
  for (let i = 0; i < n; i++) {
    const ym = addMonth(startYear, startMonth, i);
    keys.push(ym.year + '-' + String(ym.month + 1).padStart(2, '0'));
    labels.push(MONTHS[ym.month]);
  }
  const first = addMonth(startYear, startMonth, 0);
  const last = addMonth(startYear, startMonth, n - 1);
  const period = n === 1
    ? (MONTHS[first.month].toLowerCase() + ' ' + first.year)
    : (MONTHS[first.month].toLowerCase() + (first.year !== last.year ? ' ' + first.year : '') + '–' + MONTHS[last.month].toLowerCase() + ' ' + last.year);

  const zeros = () => Array.from({ length: n }, () => 0);
  const fill = (v) => Array.from({ length: n }, (_, i) => v + i);

  const heatRows = ['Supermercado', 'Casa e contas', 'Educação e infância', 'Subscrições', 'Transportes e carro', 'Restaurantes e cafés', 'Compras', 'Saúde', 'Viagens'];
  const heatVals = heatRows.map((name, r) => fill(10 + r));
  // Casa 40, Educação 20, Subscrições = subs + NOS, para o teste de dupla contagem.
  heatVals[1] = Array.from({ length: n }, () => 40);
  heatVals[2] = Array.from({ length: n }, () => 20);
  const nosM = Array.from({ length: n }, () => 30);
  const subRev = Array.from({ length: n }, () => 12);
  const subAb = Array.from({ length: n }, () => 8);
  heatVals[3] = Array.from({ length: n }, (_, i) => subRev[i] + subAb[i] + nosM[i]);

  const spendRev = fill(100);
  const spendCoverflex = fill(10);
  const spendOther = fill(5);
  const spendViaVerde = fill(7);
  const spendNos = nosM.slice();
  const spendSubsAb = subAb.slice();
  const spendEx = spendRev.map((v, i) => v + spendCoverflex[i] + spendOther[i] + spendViaVerde[i] + spendNos[i] + spendSubsAb[i]);
  const credit = zeros();
  if (n > 4) credit[3] = 250;
  const totalEx = spendEx.reduce((a, b) => a + b, 0);
  const totalFixed = heatVals[1].reduce((a, b) => a + b, 0) + heatVals[2].reduce((a, b) => a + b, 0) + heatVals[3].reduce((a, b) => a + b, 0);

  const savDep = Array.from({ length: n }, () => 100);
  const savWd = Array.from({ length: n }, () => 10);
  const savBal = [];
  let bal = 1000;
  for (let i = 0; i < n; i++) { bal += savDep[i] - savWd[i]; savBal.push(bal); }

  const biggest = [];
  for (let i = 0; i < n; i++) {
    const ym = addMonth(startYear, startMonth, i);
    const dd = '15/' + String(ym.month + 1).padStart(2, '0') + '/' + ym.year;
    biggest.push([dd, 'Loja ' + ym.year + '-' + (ym.month + 1), 'Compras', 20 + i]);
  }

  const outCount = opt.zeroCoverflex ? 0 : 4;
  const revN = opt.zeroContinente ? zeros() : Array.from({ length: n }, () => 2);

  return {
    months: labels,
    monthKeys: keys,
    period,
    updated: opt.updated || 'sintético',
    totalEx,
    totalFixed,
    totalRev: spendRev.reduce((a, b) => a + b, 0),
    totalCoverflex: spendCoverflex.reduce((a, b) => a + b, 0),
    totalViaVerde: spendViaVerde.reduce((a, b) => a + b, 0),
    totalNos: spendNos.reduce((a, b) => a + b, 0),
    totalSubsAb: spendSubsAb.reduce((a, b) => a + b, 0),
    spendEx, spendRev, spendCoverflex, spendOther, spendViaVerde, spendNos, spendSubsAb,
    nPay: Array.from({ length: n }, () => 8),
    nPayRev: Array.from({ length: n }, () => 5),
    credit,
    creditNote: 'Crédito auto sintético, fora dos totais.',
    fromPeople: zeros(),
    selfTopup: zeros(),
    savDep, savWd, savBal,
    savNote: 'Poupança sintética.',
    heatRows, heatVals,
    cats: heatRows.map((name, i) => [name, heatVals[i].reduce((a, b) => a + b, 0)]),
    merchants: opt.zeroMerchant ? [['Loja Zero', 0, 0]] : [['Continente', 40, 4], ['Amazon', 20, 2]],
    biggest,
    wdSpend: [10, 11, 12, 13, 14, 20, 22],
    weekdays: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
    bucketLabels: ['1–7', '8–14', '15–21', '22–fim'],
    bucketAll: [40, 41, 42, 43],
    bucketDays: [7, 7, 7, 7],
    bucketCard: [20, 21, 22, 23],
    recurring: [['Renda', '40 €', String(n), '440 €']],
    insights: ['Insight sintético.'],
    notes: ['Nota sintética.'],
    continente: {
      revSpend: fill(8), cfAmt: fill(3), unAmt: fill(1),
      revN, cfN: Array.from({ length: n }, () => 1), unN: Array.from({ length: n }, () => 1),
      catsTot: [['Frescos', 20]]
    },
    viaverde: {
      m: spendViaVerde, total: spendViaVerde.reduce((a, b) => a + b, 0), mediaMensal: 7, nLinhas: 10, debitosDiretos: 1,
      't_Portagens': fill(4), 't_Parques de estacionamento': fill(2), 't_Estacionamento de rua': zeros(), 't_Carregamento elétrico': fill(1),
      porTipo: { Portagens: 40, 'Parques de estacionamento': 20, 'Estacionamento de rua': 0, 'Carregamento elétrico': 10 },
      lancos: [{ lanco: 'A1', n: opt.zeroLanco ? 0 : 2, total: 10 }],
      parques: [{ parque: 'Parque', n: 1, total: 5 }],
      setembro: { linhasRegularizadas: 1, valorLinhas: 5, debitoBanco: 5, total: 7 },
      pendente: { n: 0, total: 0 }
    },
    nos: { m: nosM, total: nosM.reduce((a, b) => a + b, 0), mediaMensal: 30, mediana: 30, diaDebito: 10, variacao: 0, porDebitar: [] },
    subs: {
      lista: [{ curto: 'Serviço A', pag: 'Revolut', estado: 'ativa', dia: 3, precoAtual: 12, freq: 'mensal', total: 12 * n, m: subRev, primeiroMes: keys[0], ultimoMes: keys[n - 1] }],
      pendentes: [],
      nAtivas: 1, porMesEstimado: 20, porMesRevolut: 12, porMesActivo: 8, mensalAtivo: 20, anualMensalizado: 0,
      total: 20 * n, nPagamentos: n, mRevolut: subRev, mActivo: subAb, totalRevolut: 12 * n, totalActivo: 8 * n,
      notaAtivas: '', aviso: ''
    },
    coverflex: {
      inM: fill(15), outM: fill(10), inTotal: 15 * n, outTotal: opt.zeroCoverflex ? 0 : 10 * n,
      inCount: n, outCount, balance: 50, matTotal: 10, matCount: 2,
      cats: [['Supermercado', 10]], merchants: [['Continente', 10, 2]],
      matM: fill(3), unM: fill(7), unTotal: 7 * n, dec: null
    },
    save: {
      total: 120, easy: 40, habit: 80,
      items: [{ name: 'Corte sintético', yearSave: 40, kind: 'fácil', tip: 'Tip.', assum: 'Assum.', rank: 1 }],
      notes: ['Nota poupança.']
    }
  };
}

export const TEST_PASSWORD = 'teste-sintetico-nao-usar';
