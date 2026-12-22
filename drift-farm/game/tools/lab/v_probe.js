export default async () => { console.log('a'); const p = await import('../../pirates.js'); console.log('b', Object.keys(p)); };
