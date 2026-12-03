export const INITIAL_ACL = {
  groups: [
    { code: 'guest', name: 'Гость', parentCodes: [] as string[] },
    {
      code: 'administrator',
      name: 'Администратор',
      parentCodes: ['guest'] as string[],
    },
    { code: 'agent', name: 'Агент', parentCodes: ['guest'] as string[] },
  ],
  permissions: [] as {
    code: string;
    name: string;
    description: string;
  }[],
};
