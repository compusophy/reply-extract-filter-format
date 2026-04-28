import { ethers } from "ethers";

async function test() {
  const provider = new ethers.JsonRpcProvider("https://eth.llamarpc.com");
  try {
    console.log("Resolving vitalik.eth with llamarpc...");
    const address = await provider.resolveName("vitalik.eth");
    console.log("vitalik.eth ->", address);
  } catch (e) {
    console.error("Error with llamarpc:", e);
  }

  const provider2 = new ethers.JsonRpcProvider("https://rpc.ankr.com/eth");
  try {
    console.log("Resolving vitalik.eth with ankr...");
    const address2 = await provider2.resolveName("vitalik.eth");
    console.log("vitalik.eth ->", address2);
  } catch (e) {
    console.error("Error with ankr:", e);
  }
}
test();
