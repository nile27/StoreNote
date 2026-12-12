// GET /api/me 응답 (REQ-ACC-01)
export type Me = {
  id: string;
  name: string | null;
  email: string | null;
  provider: 'GOOGLE' | 'KAKAO';
};
