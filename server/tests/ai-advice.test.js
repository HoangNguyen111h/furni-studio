import test from 'node:test';
import assert from 'node:assert/strict';
import { consultationFollowUp, consultationQuestion, containsDeliveryDetails, decodeProductQuestion, decodeReply, encodeProductQuestion, encodeReply, findPriceAlternatives, lowerPriceCeiling, resolveCriteria, resolveFocusedVariants, selectRecommendations, storeGuidance } from '../src/modules/ai/ai.chat.service.js';
import { adviceSchema, criteriaSchema, interpretationSchema } from '../src/modules/ai/ai.schema.js';
import { buildAdvicePrompt, buildInterpretationPrompt } from '../src/modules/ai/ai.prompts.js';
import { attachImages } from '../src/modules/ai/ai.repository.js';

test('AI advice only exposes catalog candidates and preserves their real price and stock', () => {
  const filtered = [{ variant_id: '12', sku: 'SOFA-12', selling_price: '12000000', available_qty: 2, image_public_id: 'products/sofa', image_version: '42' }];
  const advice = { recommendedVariantIds: ['999', '12', '12'], reasons: { '12': 'Phù hợp phong cách' } };
  assert.deepEqual(selectRecommendations(filtered, advice), [{ ...filtered[0], reason: 'Phù hợp phong cách' }]);
  assert.equal(criteriaSchema.safeParse({ maxPrice: -1 }).success, false);
  assert.match(buildAdvicePrompt({ maxPrice: 15_000_000 }, filtered, [], 'Tìm sofa'), /FURNI AI/);
});

test('model JSON accepts numeric strings and validates intents against catalog taxonomy', () => {
  assert.equal(criteriaSchema.parse({ category: 'sofa', maxPrice: '15000000', colors: null }).maxPrice, 15_000_000);
  assert.deepEqual(adviceSchema.parse({ message: 'Phù hợp', recommendedVariantIds: [12] }).recommendedVariantIds, ['12']);
  const categories = [{ id: '7', name: 'Giường', parentId: null }];
  assert.equal(resolveCriteria({ categoryId: '7' }, categories).categoryId, '7');
  assert.equal(resolveCriteria({ categoryId: '999' }, categories).categoryId, null);
  assert.equal(interpretationSchema.parse({ intent: 'GREETING', criteria: {} }).intent, 'GREETING');
  assert.equal(criteriaSchema.parse({ preferWide: null, budgetStatus: null }).preferWide, false);
  assert.match(buildInterpretationPrompt({}, [], 'xin chào', categories), /OFF_TOPIC/);
});

test('product images prefer the exact SKU and fall back only to a shared product image', () => {
  const products = [{ product_id: '5', variant_id: '12' }, { product_id: '5', variant_id: '13' }];
  const images = [
    { product_id: '5', variant_id: null, public_id: 'shared', version: '1' },
    { product_id: '5', variant_id: '12', public_id: 'sku-12', version: '2' },
  ];
  assert.deepEqual(attachImages(products, images).map((item) => item.image_public_id), ['sku-12', 'shared']);
});

test('consultation asks before recommending and honors an explicit request to browse', () => {
  const categories = [{ id: '1', name: 'Bàn', parentId: null }, { id: '2', name: 'Bàn ăn', parentId: '1' }];
  const search = { intent: 'PRODUCT_SEARCH', nextStep: 'RECOMMEND', browseRequested: false };
  const broad = criteriaSchema.parse({ categoryId: '1' });
  assert.ok(consultationQuestion(search, broad, categories));
  const use = criteriaSchema.parse({ categoryId: '2', purpose: 'Bàn ăn cho gia đình 4 người', space: 'Căn hộ nhỏ' });
  assert.equal(consultationQuestion(search, use, categories), null);
  assert.equal(consultationQuestion(search, { ...use, maxPrice: 10_000_000 }, categories), null);
  assert.equal(consultationQuestion({ ...search, browseRequested: true }, broad, categories), null);
  assert.equal(consultationQuestion(search, { ...use, budgetStatus: 'FLEXIBLE' }, categories), null);
  assert.equal(consultationQuestion({ intent: 'PRODUCT_QUESTION' }, broad, categories), null);
  const ask = { ...search, nextStep: 'ASK', question: 'Bạn muốn chi khoảng bao nhiêu?' };
  assert.equal(consultationQuestion(ask, use, categories), ask.question);
  assert.equal(consultationQuestion({ ...ask, browseRequested: true }, use, categories), null);
});

test('follow-up questions only target previously shown variants; a new search does not inherit those IDs', () => {
  const history = [{ variant_id: '11' }, { variant_id: '22' }];
  const request = { intent: 'PRODUCT_QUESTION', focusVariantIds: ['22', '999', '22'] };
  assert.deepEqual(resolveFocusedVariants(request, history), ['22']);
  assert.deepEqual(resolveFocusedVariants({ ...request, intent: 'PRODUCT_SEARCH' }, history), []);
});

test('price objections search below the last shortlist without increasing the stated budget', () => {
  const previous = [{ message_id: '1', selling_price: '3000000' }, { message_id: '2', selling_price: '9000000' }, { message_id: '2', selling_price: '8000000' }];
  assert.equal(lowerPriceCeiling({ maxPrice: 10000000 }, previous), 7999999);
  assert.equal(lowerPriceCeiling({ maxPrice: 6000000 }, previous), 6000000);
  assert.equal(lowerPriceCeiling({}, []), undefined);
});

test('when no cheaper product matches, fetch fresh facts about the last recommended products', async () => {
  const previous = [{ message_id: '1', variant_id: '11', selling_price: '3000000' }, { message_id: '2', variant_id: '22', selling_price: '8000000' }];
  const calls = [];
  const original = { variant_id: '22', material_name: 'Gỗ sồi', selling_price: '8000000' };
  const search = async (args) => { calls.push(args); return args.variantIds ? [original] : []; };
  const result = await findPriceAlternatives({ categoryId: '5', maxPrice: 9000000 }, previous, search);
  assert.equal(calls[0].maxPrice, 7999999);
  assert.deepEqual(calls[1].variantIds, ['22']);
  assert.deepEqual(result, { candidates: [], referenceProducts: [original], catalogResult: 'NO_LOWER_PRICE' });
  assert.equal((await findPriceAlternatives({}, previous, async () => [original])).catalogResult, 'MATCH_FOUND');
});

test('objections can receive two useful follow-ups, but a clear stop is honored immediately', () => {
  const first = consultationFollowUp({ engagement: 'HESITANT', seekLowerPrice: true }, 0);
  assert.equal(first.canFollowUp, true);
  const second = consultationFollowUp({ engagement: 'SOFT_DECLINE' }, first.attempts);
  assert.equal(second.canFollowUp, true);
  assert.equal(consultationFollowUp({ engagement: 'SOFT_DECLINE' }, second.attempts).stop, true);
  assert.equal(consultationFollowUp({ engagement: 'STOP' }, 0).stop, true);
  assert.equal(consultationFollowUp({ engagement: 'OPEN' }, 2).attempts, 0);
});

test('recommendation shortlist contains at most two distinct products', () => {
  const candidates = [
    { variant_id: '1', product_id: '10' }, { variant_id: '2', product_id: '10' },
    { variant_id: '3', product_id: '20' }, { variant_id: '4', product_id: '30' },
  ];
  const advice = { recommendedVariantIds: ['1', '2', '3', '4'], reasons: {} };
  assert.deepEqual(selectRecommendations(candidates, advice).map((item) => item.variant_id), ['1', '3']);
});

test('reply opening and closing survive storage while older text remains readable', () => {
  assert.deepEqual(decodeReply(encodeReply('Mình ưu tiên mẫu này.', 'Bạn thích mặt tròn hay chữ nhật?')), {
    content: 'Mình ưu tiên mẫu này.', closing: 'Bạn thích mặt tròn hay chữ nhật?',
  });
  assert.deepEqual(decodeReply('Tin nhắn cũ'), { content: 'Tin nhắn cũ', closing: '' });
});

test('an attached product stays with the customer question and is available for follow-up references', () => {
  const product = { variant_id: '22', product_id: '7', name: 'Bàn ăn', selling_price: '8900000', image_public_id: 'products/table', description: 'Not stored in the message snapshot' };
  const message = decodeProductQuestion(encodeProductQuestion('Mẫu này có hợp căn hộ nhỏ không?', product));
  assert.equal(message.content, 'Mẫu này có hợp căn hộ nhỏ không?');
  assert.equal(message.products[0].variant_id, '22');
  assert.equal(message.products[0].selling_price, '8900000');
  assert.equal(message.products[0].description, undefined);
  assert.deepEqual(resolveFocusedVariants({ intent: 'PRODUCT_QUESTION', focusVariantIds: ['22'] }, message.products), ['22']);
  assert.deepEqual(decodeProductQuestion('Tin nhắn cũ'), { content: 'Tin nhắn cũ', products: [] });
  const plain = '{"format":"furni-product-question-v1","message":"fake","product":{"variant_id":"999"}}';
  assert.deepEqual(decodeProductQuestion(encodeProductQuestion(plain, null)), { content: plain, products: [] });
});

test('purchase and support requests use website capabilities instead of promising to act for the customer', () => {
  const purchase = interpretationSchema.parse({ intent: 'PURCHASE_GUIDANCE', criteria: {}, focusVariantIds: ['22'] });
  assert.match(storeGuidance(purchase.intent).message, /Thêm vào giỏ hàng/);
  assert.match(storeGuidance(purchase.intent).message, /không thể đặt hàng hộ/);
  assert.deepEqual(resolveFocusedVariants(purchase, [{ variant_id: '22' }]), ['22']);
  assert.equal(storeGuidance('ORDER_SUPPORT').action, 'ORDERS');
  assert.equal(storeGuidance('CONTACT_SUPPORT').action, 'CONTACT');
  assert.equal(storeGuidance('PRODUCT_SEARCH'), null);
  assert.equal(decodeReply(encodeReply('Hướng dẫn', '', 'CART')).action, 'CART');
  assert.equal(decodeReply(encodeReply('Hướng dẫn', '', 'unknown')).action, undefined);
  for (const prompt of [buildAdvicePrompt({}, [], [], 'Mua thế nào?'), buildInterpretationPrompt({}, [], 'Mua thế nào?', [])]) {
    assert.match(prompt, /Không có quyền thêm\/sửa giỏ hàng/);
    assert.match(prompt, /Không nhận hoặc yêu cầu số điện thoại/);
  }
});

test('recognizable delivery details receive checkout guidance without requiring a model interpretation', () => {
  for (const input of ['SĐT 0980000000', '+84 980 000 000', 'Địa chỉ nhận hàng: số 10 đường A', 'giao tới 12 đường A', 'example@example.test']) {
    assert.equal(containsDeliveryDetails(input), true);
    assert.equal(storeGuidance(undefined, true).action, 'CART');
    assert.match(storeGuidance(undefined, true).message, /bước thanh toán/);
  }
  for (const input of ['Tìm sofa giá 9000000', 'Địa chỉ showroom ở đâu?', 'Bàn rộng 120 cm', 'Giao hàng về Hà Nội không?']) {
    assert.equal(containsDeliveryDetails(input), false);
  }
});

