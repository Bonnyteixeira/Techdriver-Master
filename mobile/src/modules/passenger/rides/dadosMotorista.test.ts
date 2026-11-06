import { descricaoVeiculo, fotoDoMotorista } from './dadosMotorista';

describe('F5-01 — dados do motorista', () => {
  it('veículo com marca, modelo, cor e placa', () => {
    expect(descricaoVeiculo({ marca: 'Chevrolet', modelo: 'Onix', cor: 'Prata', placa: 'abc1d23' })).toBe('Chevrolet Onix · Prata · ABC1D23');
    expect(descricaoVeiculo({ marca: null, modelo: 'Onix', cor: '', placa: 'ABC1D23' })).toBe('Onix · ABC1D23');
    expect(descricaoVeiculo(null)).toBeNull();
  });

  it('foto só com URL http(s); sem ela, a inicial', () => {
    expect(fotoDoMotorista('https://cdn/x.jpg')).toBe('https://cdn/x.jpg');
    expect(fotoDoMotorista('')).toBeNull();
    expect(fotoDoMotorista(null)).toBeNull();
  });
});
