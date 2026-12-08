export const getProductDecimals = (product) => {
  const value = Number(product?.decimales ?? product?.productId?.decimales ?? product?.product?.decimales ?? 6);
  return Number.isInteger(value) && value >= 0 && value <= 6 ? value : 6;
};

export const getQuantityStep = (product) => 10 ** -getProductDecimals(product);

export const getQuantityStepString = (product) => {
  const decimals = getProductDecimals(product);
  return decimals === 0 ? '1' : `0.${'0'.repeat(decimals - 1)}1`;
};

