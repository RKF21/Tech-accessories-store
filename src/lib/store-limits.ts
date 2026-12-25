/** Shared cart and order limits, enforced on the server. */
export const MAX_CART_LINES = 50;
export const MAX_QUANTITY_PER_PRODUCT = 20;
/** PostgreSQL `integer` ceiling; prices and totals are stored as Int. */
export const MAX_DATABASE_INT = 2_147_483_647;
/** How long unpaid online-payment orders hold their stock. */
export const RESERVATION_MINUTES = 30;
/** One account cannot place more than this many orders in an hour (fake-order and stock-hoarding guard). */
export const MAX_ORDERS_PER_HOUR = 5;
/** ...nor hold more than this many online-payment orders open at once. */
export const MAX_OPEN_PAYMENT_ORDERS = 3;
