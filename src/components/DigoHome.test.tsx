import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DigoHome } from './DigoHome';
it('opens customization, progress and support from the home page', () => {
  const actions = {onBoard:vi.fn(), onQuickPhrases:vi.fn(),onFavorites:vi.fn(),onCustomize:vi.fn(),onEvolution:vi.fn(),onConnections:vi.fn()};
  render(<DigoHome name="Ana" {...actions}/>);
  fireEvent.click(screen.getByRole('button',{name:'Personalizar minha prancha'}));
  fireEvent.click(screen.getByRole('button',{name:'Minha evolução'}));
  fireEvent.click(screen.getByRole('button',{name:'Rede de apoio'}));
  expect(actions.onCustomize).toHaveBeenCalledOnce();
  expect(actions.onEvolution).toHaveBeenCalledOnce();
  expect(actions.onConnections).toHaveBeenCalledOnce();
});
