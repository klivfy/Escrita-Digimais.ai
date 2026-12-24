/**
 * Grafia de produtos e siglas comuns em chamados, por forma minúscula. Lista fechada: nome que também é palavra comum
 * ("access", "forms") ou sigla ambígua ("ad") fica de fora. Item novo entra com teste em `src/tests/product-names.test.ts`.
 */
export const PRODUCT_NAMES: Record<string, string> = {
  outlook: 'Outlook', teams: 'Teams', onedrive: 'OneDrive', sharepoint: 'SharePoint', office: 'Office', excel: 'Excel',
  powerpoint: 'PowerPoint', 'power bi': 'Power BI', windows: 'Windows', chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox',
  whatsapp: 'WhatsApp', 'active directory': 'Active Directory', bitlocker: 'BitLocker', wifi: 'Wi-Fi', 'wi-fi': 'Wi-Fi',
  vpn: 'VPN', dns: 'DNS', dhcp: 'DHCP', usb: 'USB', hdmi: 'HDMI', ssd: 'SSD', erp: 'ERP', pdf: 'PDF',
};
