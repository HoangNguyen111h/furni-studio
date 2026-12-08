import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { getGeminiClient } from '../../config/gemini.js';
import { Errors } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { withTransaction } from '../../shared/transaction.js';
import { buildAdvicePrompt, buildInterpretationPrompt } from './ai.prompts.js';
import { criteriaSchema, interpretationSchema, adviceSchema } from './ai.schema.js';
import * as repo from './ai.repository.js';
import { reserveDailyQuota } from './ai.service.js';
import { getProductDetailsTool, searchProductsTool } from './ai.tools.js';

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');

const STORE_GUIDANCE = {
  PURCHASE_GUIDANCE: {
    message:
      'Bạn mở mẫu đã chọn, chọn phiên bản và số lượng rồi nhấn “Thêm vào giỏ hàng”. Sau đó vào Giỏ hàng, đăng nhập nếu cần và tiến hành thanh toán. Bạn có thể nhập địa chỉ nhận hàng, chọn COD hoặc VNPay và xác nhận đơn tại đó. Mình chỉ tư vấn, không thể đặt hàng hộ qua chat.',
    action: 'CART',
  },
  ORDER_SUPPORT: {
    message:
      'Bạn đăng nhập và vào Đơn hàng để xem chi tiết, trạng thái và các thao tác đang được hỗ trợ cho đơn của mình. Mình không thể xem hoặc thay đổi đơn hàng cá nhân trong chat.',
    action: 'ORDERS',
  },
  CONTACT_SUPPORT: {
    message:
      'Bạn có thể liên hệ trực tiếp với FURNI STUDIO qua trang Liên hệ tư vấn. Mình chưa thể chuyển cuộc trò chuyện này cho nhân viên hoặc yêu cầu gọi lại hộ bạn.',
    action: 'CONTACT',
  },
};

/**
 * Phát hiện thông tin cá nhân/giao hàng (số điện thoại, email, địa chỉ nhà)
 * để che nội dung trước khi lưu DB và chuyển sang Gemini.
 */
export function containsDeliveryDetails(content) {
  return (
    /(?<!\d)(?:\+84[ .-]?|0)[35789](?:[ .-]?\d){8}(?!\d)/.test(content) ||
    /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i.test(content) ||
    /(?:địa chỉ(?:\s+(?:giao hàng|nhận hàng|của (?:tôi|mình)))?|giao (?:đến|tới)|số nhà)\s*[:：]\s*[^\s?]/iu.test(
      content
    ) ||
    /(?:địa chỉ(?:\s+(?:giao hàng|nhận hàng|của (?:tôi|mình)))?|giao (?:đến|tới)|số nhà)\s+(?:là\s+)?\d+[\w/]*\s+\p{L}/iu.test(
      content
    )
  );
}

/**
 * Trả về câu hướng dẫn thao tác chuẩn theo luồng thật của cửa hàng khi khách hỏi về đặt hàng, đơn hàng hoặc liên hệ.
 */
export function storeGuidance(intent, hasDeliveryDetails = false) {
  if (hasDeliveryDetails) {
    return {
      message:
        'Xin lỗi nếu bạn đã được hướng dẫn gửi thông tin nhận hàng tại đây. Mình chỉ hỗ trợ tư vấn, chưa thể nhận đơn qua chat. Bạn vui lòng thêm mẫu đã chọn vào giỏ hàng và nhập thông tin giao hàng ở bước thanh toán để bảo mật thông tin nhé.',
      action: 'CART',
    };
  }
  return Object.hasOwn(STORE_GUIDANCE, intent) ? STORE_GUIDANCE[intent] : null;
}

const PRIVATE_MESSAGE = '[Thông tin liên hệ hoặc giao hàng không được lưu trong chat]';

/**
 * Xác thực quyền sở hữu phiên chat AI (theo userId hoặc guestToken hash).
 */
function ownedSession(session, userId, guestToken) {
  if (!session) throw Errors.notFound('AI session not found');
  if (session.user_id) {
    if (String(session.user_id) !== String(userId || '')) throw Errors.forbidden();
  } else if (!guestToken || hash(guestToken) !== session.guest_token_hash) {
    throw Errors.forbidden('Invalid guest session token');
  }
  return session;
}

/**
 * Gọi Gemini ở chế độ JSON và parse kết quả theo Zod schema; tự động thử lại 1 lần nếu gặp lỗi 503 tạm thời.
 */
async function askJson(prompt, schema) {
  let response;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await getGeminiClient().models.generateContent({
        model: env.gemini.chatModel,
        contents: prompt,
        config: { responseMimeType: 'application/json' },
      });
      break;
    } catch (err) {
      if (err?.status !== 503 || attempt === 1) throw err;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  const text = response.text?.trim();
  if (!text) throw new Error('EMPTY_MODEL_RESPONSE');
  const json = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  return schema.parse(JSON.parse(json));
}

/**
 * Ghi log cảnh báo khi bước gọi model chat bị lỗi (ẩn nội dung hội thoại, chỉ ghi thông tin kỹ thuật).
 */
function logChatFailure(stage, err) {
  logger.warn('AI chat request failed', {
    stage,
    errorType: err?.name || 'Error',
    status: err?.status,
    code: err?.code,
    causeCode: err?.cause?.code,
    invalidFields: err?.issues?.map((issue) => issue.path.join('.')),
  });
}

/**
 * Chuẩn hóa tiêu chí tìm kiếm do model trích xuất và loại bỏ `categoryId` không tồn tại trong catalog.
 */
export function resolveCriteria(extracted, categories) {
  const ids = new Set(categories.map((category) => String(category.id)));
  const criteria = criteriaSchema.parse(extracted);
  if (criteria.categoryId && !ids.has(criteria.categoryId)) criteria.categoryId = null;
  if (criteria.categoryId) criteria.category = null;
  return criteria;
}

/**
 * Quyết định câu hỏi khai thác nhu cầu tiếp theo nếu người dùng chưa nêu đủ định hướng.
 */
export function consultationQuestion(interpretation, criteria, categories) {
  if (!['PRODUCT_SEARCH', 'PRODUCT_QUESTION', 'CLARIFY'].includes(interpretation.intent)) {
    return null;
  }
  if (interpretation.browseRequested) return null;
  if (interpretation.nextStep === 'ASK' && interpretation.question?.trim()) {
    return interpretation.question.trim();
  }
  if (interpretation.intent === 'PRODUCT_QUESTION') return null;
  const selected = categories.find((category) => String(category.id) === criteria.categoryId);
  const broadCategory =
    selected && categories.some((category) => category.parentId === criteria.categoryId);
  if (broadCategory && !criteria.purpose && !criteria.keyword && !criteria.space) {
    return 'Bạn định dùng món đồ này cho không gian nào?';
  }
  if (interpretation.nextStep === 'ASK' || interpretation.intent === 'CLARIFY') {
    return 'Bạn ưu tiên điều gì khi chọn món đồ này?';
  }
  return null;
}

/**
 * Lọc danh sách `focusVariantIds` để chỉ giữ lại các biến thể đã từng xuất hiện trong lịch sử hội thoại.
 */
export function resolveFocusedVariants(interpretation, previousProducts) {
  if (!['PRODUCT_QUESTION', 'PURCHASE_GUIDANCE'].includes(interpretation.intent)) return [];
  const allowed = new Set(previousProducts.map((item) => String(item.variant_id)));
  return [...new Set(interpretation.focusVariantIds || [])].filter((id) => allowed.has(id));
}

/**
 * Tính mức giá trần mới thấp hơn ít nhất 1 đồng so với mẫu rẻ nhất ở lượt gợi ý gần nhất.
 */
export function lowerPriceCeiling(criteria, previousProducts) {
  const lastMessageId = previousProducts.at(-1)?.message_id;
  const prices = previousProducts
    .filter((item) => item.message_id === lastMessageId)
    .map((item) => Number(item.selling_price))
    .filter((price) => Number.isFinite(price) && price > 0);
  return prices.length
    ? Math.min(criteria.maxPrice ?? Infinity, Math.min(...prices) - 1)
    : criteria.maxPrice;
}

/**
 * Giới hạn số lượt thuyết phục/tư vấn thêm tối đa 2 lần khi khách do dự để tránh làm phiền.
 */
export function consultationFollowUp(interpretation, previousAttempts = 0) {
  const engagement = interpretation.engagement;
  const hesitant =
    engagement === 'HESITANT' || engagement === 'SOFT_DECLINE' || interpretation.seekLowerPrice;
  const attempts = Math.max(0, Math.min(2, Number(previousAttempts) || 0));
  return {
    stop: engagement === 'STOP' || (engagement === 'SOFT_DECLINE' && attempts >= 2),
    canFollowUp: hesitant && attempts < 2,
    attempts: hesitant ? Math.min(2, attempts + 1) : engagement === 'STOP' ? attempts : 0,
  };
}

/**
 * Tìm các sản phẩm giá thấp hơn theo tiêu chí; nếu không có thì trả về mẫu cũ để tư vấn giá trị sử dụng.
 */
export async function findPriceAlternatives(
  criteria,
  previousProducts,
  search = searchProductsTool
) {
  const maxPrice = lowerPriceCeiling(criteria, previousProducts);
  const candidates = await search({ ...criteria, maxPrice, limit: 30 });
  if (candidates.length) {
    return { candidates, referenceProducts: [], catalogResult: 'MATCH_FOUND' };
  }
  const latestMessageId = previousProducts.at(-1)?.message_id;
  const ids = [
    ...new Set(
      previousProducts
        .filter((item) => item.message_id === latestMessageId)
        .map((item) => String(item.variant_id))
    ),
  ];
  const referenceProducts = ids.length ? await search({ variantIds: ids, limit: ids.length }) : [];
  return { candidates, referenceProducts, catalogResult: 'NO_LOWER_PRICE' };
}

/**
 * Đóng gói câu trả lời có cấu trúc (lời dẫn, lời kết, action) thành JSON để lưu vào cột `content`.
 */
export function encodeReply(reply, closing = '', action) {
  return JSON.stringify({ format: 'furni-advice-v1', message: reply, closing, action });
}

/**
 * Giải mã nội dung tin nhắn của trợ lý AI; giữ tương thích ngược với tin nhắn văn bản thuần cũ.
 */
export function decodeReply(content) {
  try {
    const parsed = JSON.parse(content);
    if (parsed.format === 'furni-advice-v1' && typeof parsed.message === 'string') {
      return {
        content: parsed.message,
        closing: typeof parsed.closing === 'string' ? parsed.closing : '',
        ...(['CART', 'ORDERS', 'CONTACT'].includes(parsed.action) ? { action: parsed.action } : {}),
      };
    }
  } catch {
    /* Các tin nhắn cũ được lưu dạng văn bản thuần. */
  }
  return { content, closing: '' };
}

/**
 * Đóng gói câu hỏi của người dùng kèm thông tin snapshot sản phẩm đính kèm (nếu có).
 */
export function encodeProductQuestion(content, product) {
  if (!product) {
    return JSON.stringify({ format: 'furni-product-question-v1', message: content, product: null });
  }
  const {
    variant_id,
    product_id,
    name,
    selling_price,
    color_name,
    material_name,
    length_cm,
    width_cm,
    height_cm,
    available_qty,
    image_public_id,
    image_version,
  } = product;
  return JSON.stringify({
    format: 'furni-product-question-v1',
    message: content,
    product: {
      variant_id,
      product_id,
      name,
      selling_price,
      color_name,
      material_name,
      length_cm,
      width_cm,
      height_cm,
      available_qty,
      image_public_id,
      image_version,
    },
  });
}

/**
 * Giải mã tin nhắn người dùng và tách thông tin sản phẩm đính kèm (nếu có).
 */
export function decodeProductQuestion(content) {
  try {
    const value = JSON.parse(content);
    if (value.format === 'furni-product-question-v1' && typeof value.message === 'string') {
      return {
        content: value.message,
        products: value.product?.variant_id ? [value.product] : [],
      };
    }
  } catch {
    /* Tin nhắn câu hỏi cũ được lưu dạng văn bản thuần. */
  }
  return { content, products: [] };
}

/**
 * Tạo phiên tư vấn AI mới; sinh `guestToken` ngẫu nhiên và chỉ lưu bản băm SHA-256 nếu là khách vãng lai.
 */
export async function createSession({ userId, title }) {
  const guestToken = userId ? null : crypto.randomBytes(24).toString('hex');
  const id = await repo.createSession(userId, guestToken ? hash(guestToken) : null, title || null);
  return { id, guestToken };
}

/**
 * Lấy danh sách phiên chat AI của người dùng đã đăng nhập.
 */
export async function listSessions(userId, limit, offset) {
  return repo.listSessions(userId, limit, offset);
}

/**
 * Lấy lịch sử tin nhắn và sản phẩm gợi ý của một phiên chat AI.
 */
export async function getSession(id, userId, guestToken) {
  const session = ownedSession(await repo.findSession(id), userId, guestToken);
  const messages = await repo.listMessages(id);
  const products = await repo.findMessageRecommendations(
    messages.filter((message) => message.role === 'ASSISTANT').map((message) => message.id)
  );
  return {
    id: String(session.id),
    title: session.title,
    messages: messages.map((message) =>
      message.role === 'USER'
        ? { ...message, ...decodeProductQuestion(message.content) }
        : {
            ...message,
            ...decodeReply(message.content),
            products: products.filter((product) => String(product.message_id) === String(message.id)),
          }
    ),
  };
}

/**
 * Chọn tối đa 2 biến thể gợi ý còn hàng, đảm bảo mỗi sản phẩm chỉ xuất hiện 1 lần (khử trùng product_id).
 */
export function selectRecommendations(candidates, advice) {
  const byId = new Map(candidates.map((item) => [String(item.variant_id), item]));
  const seenProducts = new Set();
  return [...new Set(advice.recommendedVariantIds)]
    .filter((id) => byId.has(id))
    .filter((id) => {
      const productId = String(byId.get(id).product_id || id);
      if (seenProducts.has(productId)) return false;
      seenProducts.add(productId);
      return true;
    })
    .slice(0, 2)
    .map((id) => {
      const reason = advice.reasons[id]?.slice(0, 500) || '';
      return { ...byId.get(id), reason };
    });
}

/**
 * Xử lý một lượt chat của người dùng với FURNI AI:
 * 1. Kiểm tra hạn mức sử dụng trong ngày và che thông tin cá nhân/giao hàng nếu có.
 * 2. Định hướng intent/tiêu chí qua Gemini (bước interpret).
 * 3. Tra cứu catalog thực tế trong DB (theo giá, danh mục, hoặc biến thể đính kèm).
 * 4. Sinh lời tư vấn và chọn tối đa 2 sản phẩm gợi ý (bước advice) rồi lưu lịch sử.
 */
export async function sendMessage({
  sessionId,
  userId,
  guestToken,
  content,
  clientMessageId,
  variantId,
  ip,
}) {
  const session = ownedSession(await repo.findSession(sessionId), userId, guestToken);
  const hasDeliveryDetails = containsDeliveryDetails(content);
  const userContent = hasDeliveryDetails ? PRIVATE_MESSAGE : content;
  const attachedProduct = variantId
    ? (await getProductDetailsTool({ variantIds: [variantId] }))[0]
    : null;
  if (variantId && !attachedProduct) {
    throw Errors.notFound('Sản phẩm đính kèm không còn khả dụng');
  }
  const history = await repo.listMessages(sessionId, 20);
  const previousRecommendations = await repo.findMessageRecommendations(
    history.filter((message) => message.role === 'ASSISTANT').map((message) => message.id)
  );
  const previousProducts = history.flatMap((message) =>
    message.role === 'USER'
      ? decodeProductQuestion(message.content).products.map((product) => ({
          ...product,
          message_id: message.id,
        }))
      : previousRecommendations.filter((product) => String(product.message_id) === String(message.id))
  );
  if (attachedProduct) previousProducts.push({ ...attachedProduct, message_id: 'current' });
  const recentMessages = history.map(({ id, role, content: text }) => ({
    role,
    content:
      role === 'ASSISTANT'
        ? [decodeReply(text).content, decodeReply(text).closing].filter(Boolean).join('\n')
        : containsDeliveryDetails(decodeProductQuestion(text).content)
          ? PRIVATE_MESSAGE
          : decodeProductQuestion(text).content,
    products: previousProducts
      .filter((product) => String(product.message_id) === String(id))
      .map(({ variant_id, name, reason, selling_price }) => ({
        variant_id,
        name,
        reason,
        selling_price,
      })),
  }));
  await withTransaction(async (conn) => {
    await reserveDailyQuota(
      conn,
      userId ? `user:${userId}` : `guest:${ip || 'unknown'}`,
      'CHAT',
      userId ? env.ai.chatDailyLimit : env.ai.guestChatLimit
    );
    await repo.insertMessage(
      conn,
      sessionId,
      'USER',
      encodeProductQuestion(userContent, attachedProduct),
      clientMessageId
    );
  });

  const savedContext =
    typeof session.context === 'string' ? JSON.parse(session.context) : session.context || {};
  let criteria = criteriaSchema.parse(
    attachedProduct ? { categoryId: String(attachedProduct.category_id) } : savedContext
  );
  let followUpAttempts = attachedProduct ? 0 : savedContext.followUpAttempts || 0;
  let reply = '';
  let closing = '';
  let action;
  let recommendations = [];
  let interpretation;
  // Không gọi Gemini bước phân tích nếu tin nhắn chứa thông tin giao hàng nhạy cảm
  const categories = hasDeliveryDetails ? [] : await repo.findActiveTaxonomy();
  try {
    if (!hasDeliveryDetails) {
      interpretation = await askJson(
        buildInterpretationPrompt(criteria, recentMessages, userContent, categories, attachedProduct),
        interpretationSchema
      );
      if (['PRODUCT_SEARCH', 'PRODUCT_QUESTION', 'CLARIFY'].includes(interpretation.intent)) {
        criteria = resolveCriteria(interpretation.criteria, categories);
      }
    }
  } catch (err) {
    logChatFailure('interpret', err);
    reply = 'FURNI AI chưa thể xử lý câu hỏi lúc này. Bạn thử gửi lại sau ít phút nhé.';
  }

  const question =
    interpretation && !(attachedProduct && interpretation.intent === 'PRODUCT_QUESTION')
      ? consultationQuestion(interpretation, criteria, categories)
      : null;
  const followUp = interpretation ? consultationFollowUp(interpretation, followUpAttempts) : null;
  if (followUp && (interpretation.intent !== 'OFF_TOPIC' || followUp.stop)) {
    followUpAttempts = followUp.attempts;
  }
  const guidance = storeGuidance(interpretation?.intent, hasDeliveryDetails);
  if (guidance) {
    reply = guidance.message;
    action = guidance.action;
    if (action === 'CART' && !hasDeliveryDetails) {
      const ids = attachedProduct
        ? [String(attachedProduct.variant_id)]
        : resolveFocusedVariants(interpretation || {}, previousProducts);
      if (ids.length) {
        const products = await getProductDetailsTool({ variantIds: ids });
        const available = products.filter((product) => Number(product.available_qty) > 0);
        if (!available.length) {
          reply =
            'Phiên bản bạn đang quan tâm hiện chưa có hàng để đặt mua. Bạn có thể mở chi tiết sản phẩm để xem các phiên bản khác còn hàng nhé.';
          action = undefined;
        } else {
          recommendations = selectRecommendations(available, {
            recommendedVariantIds: ids,
            reasons: {},
          });
        }
      }
    }
  } else if (followUp?.stop) {
    reply = 'Mình hiểu rồi. Bạn cứ cân nhắc thoải mái nhé, khi nào cần mình vẫn sẵn sàng hỗ trợ.';
  } else if (interpretation?.intent === 'OFF_TOPIC') {
    reply =
      'Mình chỉ hỗ trợ tư vấn nội thất và sản phẩm của FURNI STUDIO. Bạn muốn tìm món đồ nào cho không gian của mình?';
  } else if (question && !interpretation.seekLowerPrice) {
    reply = question;
  } else if (interpretation) {
    const needsProducts = ['PRODUCT_SEARCH', 'PRODUCT_QUESTION', 'CLARIFY'].includes(
      interpretation.intent
    );
    const hasSearch = Boolean(
      criteria.categoryId ||
        criteria.category ||
        criteria.keyword ||
        criteria.maxPrice ||
        criteria.materials.length ||
        criteria.colors.length ||
        criteria.styles.length ||
        criteria.maxLengthCm ||
        criteria.maxWidthCm
    );
    const focusIds =
      attachedProduct && interpretation.intent === 'PRODUCT_QUESTION'
        ? [String(attachedProduct.variant_id)]
        : resolveFocusedVariants(interpretation, previousProducts);
    const priceObjection = interpretation.seekLowerPrice && interpretation.intent === 'PRODUCT_SEARCH';
    const searchCriteria = priceObjection
      ? { ...criteria, maxPrice: lowerPriceCeiling(criteria, previousProducts) }
      : criteria;
    const priceResult =
      priceObjection && hasSearch ? await findPriceAlternatives(criteria, previousProducts) : null;
    const candidates = priceResult
      ? priceResult.candidates
      : focusIds.length
        ? await getProductDetailsTool({ variantIds: focusIds })
        : needsProducts && hasSearch
          ? await searchProductsTool({ ...searchCriteria, limit: 30 })
          : [];
    if (needsProducts && !hasSearch && !focusIds.length) {
      reply =
        interpretation.question ||
        'Bạn đang tìm loại nội thất nào? Mình sẽ tra các mẫu hiện có trong cửa hàng.';
    } else {
      try {
        const advice = await askJson(
          buildAdvicePrompt(searchCriteria, candidates, recentMessages, content, {
            intent: interpretation.intent,
            strategy: interpretation.strategy,
            focusIds,
            seekLowerPrice: interpretation.seekLowerPrice,
            engagement: interpretation.engagement,
            canFollowUp: followUp.canFollowUp,
            originalBudget: criteria.maxPrice,
            attachedProduct,
            referenceProducts: priceResult?.referenceProducts || [],
            catalogResult:
              priceResult?.catalogResult ||
              (needsProducts ? (candidates.length ? 'MATCH_FOUND' : 'NO_MATCH') : 'NOT_REQUESTED'),
          }),
          adviceSchema
        );
        const eligibleReferences = (priceResult?.referenceProducts || []).filter(
          (item) => criteria.maxPrice == null || Number(item.selling_price) <= criteria.maxPrice
        );
        recommendations = needsProducts
          ? selectRecommendations(
              [...candidates, ...eligibleReferences].filter(
                (item) => Number(item.available_qty) > 0
              ),
              advice
            )
          : [];
        reply = advice.message;
        closing = advice.closing;
      } catch (err) {
        logChatFailure('advice', err);
        reply = candidates.length
          ? 'Mình đã tìm được các mẫu theo tiêu chí của bạn, nhưng chưa thể tư vấn kỹ hơn lúc này.'
          : needsProducts
            ? 'Hiện mình chưa tìm được mẫu đáp ứng yêu cầu này. Bạn có thể cho mình biết tiêu chí nào linh hoạt hơn không?'
            : 'FURNI AI chưa thể trả lời lúc này. Bạn thử lại sau ít phút nhé.';
        // Khi model tư vấn gặp lỗi nhưng đã có sản phẩm khớp DB, vẫn trả thẻ sản phẩm để khách tự xem
        if (interpretation.intent === 'PRODUCT_SEARCH') {
          recommendations = selectRecommendations(candidates, {
            recommendedVariantIds: candidates.map((item) => String(item.variant_id)),
            reasons: {},
          });
        }
      }
    }
  }

  const storedReply =
    recommendations.length || closing || action ? encodeReply(reply, closing, action) : reply;
  const messageId = await withTransaction((conn) =>
    repo.saveReply(
      conn,
      sessionId,
      storedReply,
      { ...criteria, followUpAttempts },
      recommendations
    )
  );
  return {
    messageId,
    reply,
    closing,
    action,
    candidates: recommendations,
    attachedProduct,
    userContent,
  };
}
