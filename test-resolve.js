import { ethers } from "ethers";

async function test() {
  const provider = new ethers.JsonRpcProvider("https://cloudflare-eth.com");
  try {
    console.log("Resolving vitalik.eth...");
    const address = await provider.resolveName("vitalik.eth");
    console.log("vitalik.eth ->", address);
  } catch (e) {
    console.error("Error:", e);
  }
}
test();
