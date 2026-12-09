import PocketBase from 'pocketbase';

const pb = new PocketBase('http://185.126.114.231:8090');

async function getRules() {
  await pb.collection('_superusers').authWithPassword(process.env.PB_ADMIN_EMAIL || '', process.env.PB_ADMIN_PASSWORD || '');
  const collection = await pb.collections.getOne('buildings');
  console.log("Buildings rules:", {
    listRule: collection.listRule,
    viewRule: collection.viewRule,
    createRule: collection.createRule,
    updateRule: collection.updateRule,
    deleteRule: collection.deleteRule,
  });
}

getRules().catch(console.error);
