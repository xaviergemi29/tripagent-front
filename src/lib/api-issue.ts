import { z } from "zod";

/**
 * Error de validación de un campo del cuerpo (`issues` de un 400 de la API): `path` relativo al
 * body, sin prefijo `body`, con los índices de arreglo como números; `message` ya en español.
 */
export const apiIssueSchema = z.object({
  path: z.array(z.union([z.string(), z.number()])),
  message: z.string().trim().min(1),
});
export type ApiIssue = z.infer<typeof apiIssueSchema>;

/** Se queda solo con los `issues` bien formados; cualquier otra cosa (o su ausencia) da `[]`. */
export const parseApiIssues = (value: unknown): ApiIssue[] =>
  Array.isArray(value)
    ? value.flatMap((item) => {
        const parsed = apiIssueSchema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
      })
    : [];
