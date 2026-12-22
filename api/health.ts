import { GEMINI_MODEL } from '../lib/mathGenerator.js';

interface VercelLikeRequest {
  method?: string;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (payload: unknown) => void;
}

export default function handler(_req: VercelLikeRequest, res: VercelLikeResponse) {
  res.status(200).json({
    ok: true,
    model: GEMINI_MODEL,
    hasApiKey: Boolean(process.env.GEMINI_API_KEY),
  });
}
