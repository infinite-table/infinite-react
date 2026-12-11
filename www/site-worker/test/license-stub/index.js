// Stands in for ../../../license-worker in the tests: answers with what it got.
export default {
  async fetch(request) {
    return Response.json(
      {
        worker: 'license',
        method: request.method,
        url: request.url,
        signature: request.headers.get('x-signature'),
        body: await request.text(),
      },
      { status: 201 },
    );
  },
};
