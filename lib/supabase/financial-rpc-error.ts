type FinancialRpcError = {
  code?: string;
};

export function mapFinancialRpcError(error: FinancialRpcError) {
  switch (error.code) {
    case "P1001":
      return { status: 400, message: "Data permintaan tidak valid." };
    case "P1002":
      return {
        status: 404,
        message: "Produk, pelanggan, atau transaksi tidak ditemukan.",
      };
    case "P1004":
      return {
        status: 409,
        message: "Stok berubah atau tidak cukup. Muat ulang katalog lalu coba lagi.",
      };
    case "P1005":
      return { status: 400, message: "Nominal pembayaran melebihi saldo kasbon." };
    case "P1006":
      return {
        status: 409,
        message: "Kunci idempotensi sudah digunakan dengan data berbeda.",
      };
    case "P1007":
      return {
        status: 409,
        message: "Stok barang kulakan sudah terpakai dan tidak cukup untuk dikoreksi.",
      };
    case "P1008":
      return { status: 400, message: "Total transaksi melebihi batas yang diperbolehkan." };
    case "23505":
      return { status: 409, message: "Permintaan duplikat. Muat ulang lalu coba lagi." };
    default:
      return { status: 500, message: "Perubahan transaksi belum dapat disimpan." };
  }
}
