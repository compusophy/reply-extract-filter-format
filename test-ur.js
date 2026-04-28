import { ethers } from 'ethers';

async function test() {
  const provider = new ethers.JsonRpcProvider('https://cloudflare-eth.com');
  
  const urAddress = '0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe';
  
  // addr(bytes32)
  const addrSelector = '0x3b3b57de';
  
  const names = ['vitalik.eth', 'dwr.eth', 'nonexistent123xya.eth'];
  
  const multicallAddress = '0xcA11bde05977b3631167028862bE2a173976CA11';
  const multicallAbi = [
    'function aggregate3(tuple(address target, bool allowFailure, bytes callData)[] calls) payable returns (tuple(bool success, bytes returnData)[] returnData)'
  ];
  const urAbi = [
    'function resolve(bytes name, bytes data) view returns (bytes, address)'
  ];
  const urContract = new ethers.Contract(urAddress, urAbi, provider);
  const mcContract = new ethers.Contract(multicallAddress, multicallAbi, provider);
  
  const calls = names.map(name => {
    const node = ethers.namehash(name);
    const data = addrSelector + node.substring(2);
    const dnsName = ethers.dnsEncode(name);
    
    // Encode the call to UniversalResolver.resolve(dnsName, data)
    const callData = urContract.interface.encodeFunctionData('resolve', [dnsName, data]);
    
    return {
      target: urAddress,
      allowFailure: true,
      callData
    };
  });
  
  const results = await mcContract.aggregate3.staticCall(calls);
  
  results.forEach((res, i) => {
    if (res.success) {
      try {
        const decoded = urContract.interface.decodeFunctionResult('resolve', res.returnData);
        const addrData = decoded[0]; // bytes
        if (addrData && addrData !== '0x') {
          const address = ethers.AbiCoder.defaultAbiCoder().decode(['address'], addrData)[0];
          console.log(names[i], address);
        } else {
          console.log(names[i], 'No address');
        }
      } catch (e) {
          console.log(names[i], 'Decode error', e.message);
      }
    } else {
      console.log(names[i], 'Failed (Name maybe invalid or not found)');
    }
  });
}

test().catch(console.error);
