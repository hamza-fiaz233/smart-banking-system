// Same masking as Q20 in smartbank.sql:  CONCAT(LEFT(cnic,5),'-*******-',RIGHT(cnic,1))
const maskCnic = (cnic) => (cnic ? `${cnic.slice(0, 5)}-*******-${cnic.slice(-1)}` : cnic);
const maskCard = (no) => (no ? `**** **** **** ${no.slice(-4)}` : no);
module.exports = { maskCnic, maskCard };
