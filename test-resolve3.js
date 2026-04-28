import { ethers } from "ethers";

async function test() {
  const provider = new ethers.JsonRpcProvider("https://rpc.paramcorp.xyz/eth");
  try {
    console.log("Resolving vitalik.eth with paramcorp...");
    const address = await provider.resolveName("vitalik.eth");
    console.log("vitalik.eth ->", address);
  } catch (e) {
    console.error("Error with paramcorp:", e);
  }

  const rpcs = [
    "https://eth.meowrpc.com",
    "https://api.securerpc.com/v1",
    "https://rpc.builder0x69.io"
  ];
  for (const url of rpcs) {
    console.log("Trying", url);
    try {
      const p = new ethers.JsonRpcProvider(url);
      const a = await p.resolveName("vitalik.eth");
      console.log(url, "->", a);
    } catch (e) {
      console.log(url, "error", e.message);
    }
  }
}
test();
