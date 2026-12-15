const nextConfig = {
  // The OCR library starts its own worker files, so Next.js must not bundle it.
  serverExternalPackages: ["tesseract.js"],
};
export default nextConfig;
