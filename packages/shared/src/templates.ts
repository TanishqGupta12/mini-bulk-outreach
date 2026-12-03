export type TemplateVars = {
  firstName?: string;
  lastName?: string;
  email?: string;
  company?: string;
  title?: string;
};

export function renderTemplate(template: string, vars: TemplateVars): string {
  return template
    .replace(/\{\{firstName\}\}/g, vars.firstName ?? '')
    .replace(/\{\{lastName\}\}/g, vars.lastName ?? '')
    .replace(/\{\{email\}\}/g, vars.email ?? '')
    .replace(/\{\{company\}\}/g, vars.company ?? '')
    .replace(/\{\{title\}\}/g, vars.title ?? '');
}
