// API Configuration
// Accepts either a backend origin (https://your-backend.onrender.com)
// or an /api-suffixed URL (http://localhost:5000/api).
const RAW_API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').trim();
const STRIPPED_API_URL = RAW_API_URL.replace(/\/+$/, '');

export const BACKEND_ORIGIN = STRIPPED_API_URL.replace(/\/api$/i, '');
export const API_BASE_URL = `${BACKEND_ORIGIN}/api`;
export const HEALTH_CHECK_URL = `${BACKEND_ORIGIN}/health`;

export default API_BASE_URL;
