import proof from "../../evidence/proof.json";

export function handleProof(): Response {
  return Response.json(proof, {
    headers: { "cache-control": "no-store" },
  });
}
