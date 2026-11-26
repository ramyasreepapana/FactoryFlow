export function sendSuccess(res, data, message = 'Success', statusCode = 200, meta = undefined) {
  const payload = {
    success: true,
    message,
    data,
  };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

export function sendPaginated(res, { items, total, page, limit }, message = 'Success') {
  return res.status(200).json({
    success: true,
    message,
    data: items,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export function parsePagination(query) {
  const page = Math.max(1, Number.parseInt(query.page || '1', 10) || 1);
  const limit = Math.min(200, Math.max(1, Number.parseInt(query.limit || '20', 10) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}
