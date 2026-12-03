/* 市场修正、循环融资、资本支出与现金流分类回归。 */
import { createRequire } from 'node:module';
import { classifyKnowledgeCategory } from '../server/server.mjs';

const req = createRequire(process.env.PW_BASE || 'C:/Users/NORA/.workbuddy/binaries/node/workspace/');
const { chromium } = req('playwright-core');
const BASE = process.env.FINLENS_TEST_BASE || 'http://127.0.0.1:8787';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.goto(BASE, { waitUntil: 'networkidle' });

const results = await page.evaluate(() => {
  const cards = [
    {
      key: 'market-correction',
      expected: 'finance',
      card: {
        term: 'Market correction',
        en: 'Market correction',
        category: 'background',
        cardType: 'phenomenon',
        one: '股票市场从近期高点明显回撤。',
        body: '广泛股票指数从近期收盘高点下跌约 10%，反映资产价格、估值和投资者回撤风险。'
      }
    },
    {
      key: 'housing-correction',
      expected: 'background',
      card: {
        term: 'Housing market correction',
        en: 'Housing market correction',
        category: 'finance',
        cardType: 'phenomenon',
        one: '住宅价格从高位回落。',
        body: '这是房地产供需和住房可负担性的调整，不涉及证券或金融资产定价。'
      }
    },
    {
      key: 'circular-financing',
      expected: 'finance',
      expectedSecondary: 'background',
      card: {
        term: 'Circular financing',
        en: 'Circular financing',
        category: 'background',
        cardType: 'mechanism',
        one: '投资、采购和云承诺在关联企业之间形成资金闭环。',
        body: '投资方投资客户，客户承诺采购算力；供应商融资和后续再融资依赖同一闭环中的收入与现金流，形成信用暴露和流动性风险。'
      }
    },
    {
      key: 'accounting-circular',
      expected: 'background',
      card: {
        term: 'Circular accounting entries',
        en: 'Circular accounting entries',
        category: 'finance',
        cardType: 'mechanism',
        one: '资金在内部账户之间循环记账。',
        body: '这是会计分录重分类和内部控制流程，没有融资、债权债务或金融资产暴露。'
      }
    },
    {
      key: 'capex-cash-flow',
      expected: 'finance',
      expectedSecondary: 'background',
      card: {
        term: 'Capital expenditure versus cash flow',
        en: 'Capital expenditure versus cash flow',
        category: 'background',
        cardType: 'mechanism',
        one: '资本支出与经营现金流、自由现金流之间的比较。',
        body: '资本支出扩张挤压经营现金流和自由现金流，扩大融资缺口并降低流动性，最终影响债务与信用风险。'
      }
    },
    {
      key: 'capex-only',
      expected: 'background',
      card: {
        term: 'Capital expenditure',
        en: 'Capital expenditure',
        category: 'finance',
        cardType: 'concept',
        one: '取得或改良长期资产的支出。',
        body: '企业采购设备、建设厂房和基础设施，属于实体资本形成。'
      }
    },
    {
      key: 'capex-cash-flow-method',
      expected: 'finance',
      expectedSecondary: 'method',
      card: {
        term: 'Capital expenditure versus cash flow analysis',
        en: 'Capital expenditure versus cash flow analysis',
        category: 'background',
        cardType: 'method',
        one: '用统一口径比较资本支出与现金流可持续性。',
        body: '分析以公司披露数据、期间和币种为输入，计算经营现金流、自由现金流和融资缺口，并解释结果与适用边界。',
        methodSteps: [
          '统一期间、币种和资本支出口径，并列出假设。',
          '计算经营现金流、自由现金流和融资缺口，进行敏感性检验。'
        ]
      }
    },
    {
      key: 'purchasing-power',
      expected: 'background',
      card: {
        term: 'Purchasing Power',
        en: 'Purchasing Power',
        category: 'background',
        cardType: 'concept',
        one: '购买力衡量一单位货币能买到的商品与服务。',
        body: '购买力受名义工资、物价、税收和补贴影响；通胀高于名义工资增速时，实际购买力下降。'
      }
    },
    {
      key: 'purchasing-power-measurement',
      expected: 'background',
      expectedSecondary: 'method',
      card: {
        term: 'Purchasing Power Measurement',
        en: 'Purchasing Power Measurement',
        category: 'background',
        cardType: 'method',
        one: '用价格指数和支出口径衡量一单位货币的实际购买力。',
        body: '分析选择代表性商品篮子、价格数据和基期作为输入，按支出权重计算价格指数，并用名义收入平减得到实际购买力；输出需解释口径、权重变化和适用边界。',
        methodSteps: [
          '确定商品篮子、基期和价格数据来源。',
          '按支出权重计算价格指数，并用其平减名义收入，进行敏感性检验。'
        ]
      }
    }
  ];
  return cards.map(item => ({
    key: item.key,
    expected: item.expected,
    expectedSecondary: item.expectedSecondary || '',
    result: classifyKnowledgeCategoryClient(item.card)
  }));
});

const failures = [];
const check = (name, condition, extra = '') => {
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`);
  if (!condition) failures.push(name);
};

for (const item of results) {
  check(`${item.key} classified as ${item.expected}`,
    item.result.category === item.expected,
    JSON.stringify(item.result));
  if (item.expectedSecondary) {
    check(`${item.key} cross-listed with ${item.expectedSecondary}`,
      item.result.categories?.includes(item.expectedSecondary),
      JSON.stringify(item.result.categories));
  }
}

const macroCases = [
  {
    key: 'real-wages',
    expected: 'background',
    card: {
      term: 'Real wages', en: 'Real wages', category: 'finance', cardType: 'concept',
      one: '扣除物价变化后的劳动报酬。',
      body: '实际工资衡量工资能够购买的商品与服务，是劳动市场和家庭实际收入指标。'
    }
  },
  {
    key: 'wage-growth',
    expected: 'background',
    card: {
      term: 'Wage growth', en: 'Wage growth', category: 'finance', cardType: 'concept',
      one: '劳动者名义或实际工资的增速。',
      body: '工资增长反映劳动市场紧张程度、生产率变化和家庭收入形成。'
    }
  },
  {
    key: 'real-income',
    expected: 'background',
    card: {
      term: 'Real income', en: 'Real income', category: 'finance', cardType: 'concept',
      one: '按物价调整后的家庭可支配收入。',
      body: '实际收入衡量家庭能够购买的商品和服务，是生活水平和消费能力的宏观指标。'
    }
  },
  {
    key: 'fiscal-surplus',
    expected: 'background',
    card: {
      term: 'Fiscal surplus', en: 'Fiscal surplus', category: 'finance', cardType: 'concept',
      one: '政府收入超过支出的余额。',
      body: '财政盈余反映公共预算状况，并会影响政府债务发行和市场利率环境。'
    }
  },
  {
    key: 'bracket-creep',
    expected: 'background',
    card: {
      term: 'Bracket creep', en: 'Bracket creep', category: 'finance', cardType: 'mechanism',
      one: '通胀使名义收入进入更高税档。',
      body: '这是税收制度与名义收入调整之间的政策现象，影响家庭实际税负。'
    }
  },
  {
    key: 'tax-incidence',
    expected: 'background',
    card: {
      term: 'Tax incidence', en: 'Tax incidence', category: 'finance', cardType: 'concept',
      one: '税收负担在不同经济主体之间的分配。',
      body: '税负归宿取决于供需弹性、价格调整和市场结构，属于公共经济分析。'
    }
  },
  {
    key: 'inflation-expectations',
    expected: 'background',
    card: {
      term: 'Inflation expectations', en: 'Inflation expectations', category: 'finance', cardType: 'concept',
      one: '家庭和企业对未来物价变化的预期。',
      body: '通胀预期影响工资谈判、消费、储蓄和货币政策判断。'
    }
  },
  {
    key: 'government-debt-service-cost',
    expected: 'background',
    card: {
      term: 'Government debt-service cost', en: 'Government debt-service cost', category: 'finance', cardType: 'concept',
      one: '政府为存量债务支付的利息成本。',
      body: '该指标属于公共预算和财政可持续性分析，受利率和债务期限结构影响。'
    }
  },
  {
    key: 'breakeven-inflation',
    expected: 'finance',
    card: {
      term: 'Breakeven inflation', en: 'Breakeven inflation', category: 'background', cardType: 'concept',
      one: '名义债券与通胀挂钩债券收益率之差隐含的通胀补偿。',
      body: '这是通过国债市场交易价格和收益率计算出的市场隐含通胀指标。'
    }
  },
  {
    key: 'inflation-swap',
    expected: 'finance',
    card: {
      term: 'Inflation swap', en: 'Inflation swap', category: 'background', cardType: 'concept',
      one: '交易双方交换固定通胀补偿与已实现通胀现金流的衍生品。',
      body: '该合约用于转移通胀风险，现金流和估值取决于通胀指数与折现率。'
    }
  },
  {
    key: 'corporate-debt-service-cost',
    expected: 'finance',
    card: {
      term: 'Corporate debt-service cost', en: 'Corporate debt-service cost', category: 'background', cardType: 'concept',
      one: '企业为贷款和债券支付的利息与本金成本。',
      body: '该指标影响企业现金流、偿债覆盖、信用风险和融资结构。'
    }
  }
];
const clientMacroResults = await page.evaluate(cards =>
  cards.map(card => classifyKnowledgeCategoryClient(card)), macroCases.map(item => item.card));
for (const [index, item] of macroCases.entries()) {
  const clientResult = clientMacroResults[index];
  const serverResult = classifyKnowledgeCategory(item.card);
  check(`${item.key} follows the primary-object category boundary`,
    clientResult.category === item.expected && serverResult.category === item.expected,
    JSON.stringify({ client: clientResult, server: serverResult }));
}

await context.close();
await browser.close();
const total = results.length + results.filter(item => item.expectedSecondary).length + macroCases.length;
console.log(`\n=== ${total - failures.length}/${total} passed ===`);
if (failures.length) process.exitCode = 1;
