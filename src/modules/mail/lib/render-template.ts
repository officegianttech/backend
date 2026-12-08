import path from "node:path";
import ejs from "ejs";

const templatesDir = path.join(process.cwd(), "emails", "templates");

export async function renderEmailTemplate(
  templateName: string,
  data: Record<string, unknown>,
) {
  const filePath = path.join(templatesDir, `${templateName}.ejs`);
  return ejs.renderFile(filePath, data, { async: true });
}
